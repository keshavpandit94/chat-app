import { Server } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt.js';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { MessageReceipt } from '../models/MessageReceipt.js';
import { CallLog } from '../models/CallLog.js';
import {
  setUserOnline,
  setUserOffline,
  getUserPresence,
  setTypingState,
} from '../services/presenceService.js';

export const initSocketServer = (httpServer, clientUrl) => {
  const io = new Server(httpServer, {
    cors: {
      origin: clientUrl || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Socket Authentication Handshake Middleware
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication error: Token required'));
      }

      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.userId).select('_id username displayName avatarUrl isSuspended');

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      if (user.isSuspended) {
        return next(new Error('Authentication error: Account suspended'));
      }

      socket.user = user;
      socket.userId = user._id.toString();
      next();
    } catch (err) {
      next(new Error('Authentication error: ' + err.message));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    console.log(`[Socket.IO] User connected: ${socket.user.username} (${socket.id})`);

    // Join personal notification room immediately
    socket.join(`user:${userId}`);

    // Mark user online asynchronously without blocking event listener registration
    (async () => {
      try {
        await setUserOnline(userId, socket.id);
        await User.findByIdAndUpdate(userId, { isOnline: true });

        // Respect user privacy setting for online presence broadcast
        const userSettings = socket.user.settings || {};
        const allowBroadcast = userSettings.onlineStatusVisibility !== 'nobody';

        if (allowBroadcast) {
          io.emit('presence:update', {
            userId,
            isOnline: true,
            lastSeen: new Date(),
          });
        }
      } catch (err) {
        console.error('[Socket.IO] Presence init error:', err.message);
      }
    })();

    // 1. Join Conversation Room
    socket.on('conversation:join', async (data, callback) => {
      try {
        const { conversationId } = data;
        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: userId,
        });

        if (!conversation) {
          if (callback) callback({ error: 'Conversation not found or unauthorized' });
          return;
        }

        socket.join(`conv:${conversationId}`);
        if (callback) callback({ status: 'ok', conversationId });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 2. Leave Conversation Room
    socket.on('conversation:leave', (data) => {
      if (data?.conversationId) {
        socket.leave(`conv:${data.conversationId}`);
      }
    });

    // 3. Send Message (Real-Time + Idempotency)
    socket.on('message:send', async (data, callback) => {
      try {
        const { conversationId, clientTempId, type = 'text', content = '', attachments = [], replyTo = null, forwardFrom = null } = data;

        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: userId,
        });

        if (!conversation) {
          if (callback) callback({ error: 'Conversation not found or unauthorized' });
          return;
        }

        // Enforce blocked users & group send permissions
        if (conversation.type === 'direct') {
          const otherId = conversation.participants.find((p) => p.toString() !== userId);
          if (otherId) {
            const [sender, receiver] = await Promise.all([
              User.findById(userId).select('blockedUsers'),
              User.findById(otherId).select('blockedUsers'),
            ]);
            const senderBlocked = sender?.blockedUsers?.some((id) => id.toString() === otherId.toString());
            const receiverBlocked = receiver?.blockedUsers?.some((id) => id.toString() === userId);
            if (senderBlocked || receiverBlocked) {
              if (callback) callback({ error: 'Cannot send message: user is blocked' });
              return;
            }
          }
        } else if (conversation.type === 'group') {
          const isAdmin = conversation.groupMeta?.admins?.some((id) => id.toString() === userId);
          if (!isAdmin && conversation.groupMeta?.permissions?.membersCanSendMessages === false) {
            if (callback) callback({ error: 'Only admins can send messages in this group' });
            return;
          }
        }

        // Idempotency check with clientTempId
        let message = null;
        if (clientTempId) {
          message = await Message.findOne({ conversationId, clientTempId });
        }

        if (!message) {
          message = await Message.create({
            conversationId,
            senderId: userId,
            clientTempId,
            type,
            content,
            attachments,
            replyTo,
            forwardFrom,
          });

          conversation.lastMessage = message._id;
          conversation.lastMessageAt = message.createdAt;
          await conversation.save();

          // Create initial receipts for participants
          const receiptPromises = conversation.participants.map((pId) => {
            const isSender = pId.toString() === userId;
            return MessageReceipt.create({
              messageId: message._id,
              conversationId,
              userId: pId,
              status: isSender ? 'read' : 'sent',
              readAt: isSender ? message.createdAt : null,
            });
          });
          await Promise.all(receiptPromises);
        }

        const populatedMessage = await Message.findById(message._id)
          .populate('senderId', '_id username displayName avatarUrl')
          .populate({
            path: 'replyTo',
            select: '_id content senderId type attachments',
            populate: { path: 'senderId', select: '_id username displayName' },
          });

        // Broadcast to conversation room AND direct to all participants' user rooms
        // This ensures the receiver gets the message in real-time whether they are currently in the room or browsing other chats
        io.to(`conv:${conversationId}`).emit('message:new', {
          conversationId,
          message: populatedMessage,
        });

        conversation.participants.forEach((participantId) => {
          const pIdStr = participantId.toString();
          // Emit to user's private notification channel so receiver gets it instantly even if not in conv room
          io.to(`user:${pIdStr}`).emit('message:new', {
            conversationId,
            message: populatedMessage,
          });

          io.to(`user:${pIdStr}`).emit('conversation:updated', {
            conversationId,
            lastMessage: populatedMessage,
            lastMessageAt: message.createdAt,
          });
        });

        if (callback) {
          callback({
            status: 'ok',
            message: populatedMessage,
            clientTempId,
          });
        }
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 4. Message Delivered Receipt
    socket.on('message:delivered', async (data) => {
      try {
        const { messageId, conversationId } = data;
        const now = new Date();

        await MessageReceipt.updateOne(
          { messageId, userId, status: 'sent' },
          { status: 'delivered', deliveredAt: now }
        );

        io.to(`conv:${conversationId}`).emit('message:delivered_receipt', {
          messageId,
          conversationId,
          userId,
          deliveredAt: now,
        });
      } catch (err) {
        console.error('[Socket] message:delivered error:', err);
      }
    });

    // 5. Message Read Receipt
    socket.on('message:read', async (data) => {
      try {
        const { conversationId, messageIds } = data;
        const now = new Date();

        if (Array.isArray(messageIds) && messageIds.length > 0) {
          await MessageReceipt.updateMany(
            { conversationId, userId, messageId: { $in: messageIds }, status: { $ne: 'read' } },
            { status: 'read', readAt: now }
          );

          io.to(`conv:${conversationId}`).emit('message:read_receipt', {
            conversationId,
            userId,
            messageIds,
            readAt: now,
          });
        }
      } catch (err) {
        console.error('[Socket] message:read error:', err);
      }
    });

    // 6. Typing Indicators
    socket.on('typing:start', async (data) => {
      const { conversationId } = data;
      await setTypingState(conversationId, userId, true);
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        username: socket.user.username,
        isTyping: true,
      });
    });

    socket.on('typing:stop', async (data) => {
      const { conversationId } = data;
      await setTypingState(conversationId, userId, false);
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        username: socket.user.username,
        isTyping: false,
      });
    });

    // 7. Emoji Reaction
    socket.on('message:reaction', async (data, callback) => {
      try {
        const { messageId, conversationId, emoji } = data;
        const message = await Message.findById(messageId);
        if (!message) return;

        const existingIndex = message.reactions.findIndex(
          (r) => r.userId.toString() === userId && r.emoji === emoji
        );

        if (existingIndex > -1) {
          message.reactions.splice(existingIndex, 1);
        } else {
          message.reactions.push({ userId, emoji, createdAt: new Date() });
        }

        await message.save();

        io.to(`conv:${conversationId}`).emit('message:reaction_updated', {
          messageId,
          conversationId,
          reactions: message.reactions,
        });

        if (callback) callback({ status: 'ok', reactions: message.reactions });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 8. Message Pin/Unpin Real-Time Event
    socket.on('message:pin', async (data) => {
      try {
        const { messageId, conversationId } = data;
        const message = await Message.findById(messageId);
        if (!message) return;

        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: userId,
        });
        if (!conversation) return;

        message.isPinned = !message.isPinned;
        await message.save();

        if (message.isPinned) {
          if (!conversation.pinnedMessageIds.includes(message._id)) {
            conversation.pinnedMessageIds.push(message._id);
          }
        } else {
          conversation.pinnedMessageIds = conversation.pinnedMessageIds.filter(
            (id) => id.toString() !== message._id.toString()
          );
        }
        await conversation.save();

        io.to(`conv:${conversationId}`).emit('message:pin_updated', {
          messageId,
          conversationId,
          isPinned: message.isPinned,
        });
      } catch (err) {
        console.error('[Socket] message:pin error:', err);
      }
    });

    // 8. Presence Inquiry
    socket.on('presence:check', async (data, callback) => {
      const { targetUserId } = data;
      const presence = await getUserPresence(targetUserId);
      if (callback) callback(presence);
    });

    // 9. WebRTC Audio & Video Call Signaling (Phase 2 & Phase 3)
    socket.on('call:initiate', async (data, callback) => {
      try {
        const { targetUserId, conversationId, callType = 'audio' } = data || {};
        if (!targetUserId) {
          if (callback) callback({ error: 'Target user required' });
          return;
        }

        const [caller, target] = await Promise.all([
          User.findById(userId).select('_id username displayName avatarUrl blockedUsers'),
          User.findById(targetUserId).select('_id blockedUsers'),
        ]);

        const isBlocked =
          caller?.blockedUsers?.some((id) => id.toString() === targetUserId) ||
          target?.blockedUsers?.some((id) => id.toString() === userId);
        if (isBlocked) {
          if (callback) callback({ error: 'Cannot call a blocked user' });
          return;
        }

        const presence = await getUserPresence(targetUserId);

        const callLog = await CallLog.create({
          conversationId,
          callerId: userId,
          calleeId: targetUserId,
          callType,
          status: presence.isOnline ? 'ringing' : 'missed',
        });

        if (presence.isOnline) {
          io.to(`user:${targetUserId}`).emit('call:incoming', {
            callId: callLog._id.toString(),
            caller: {
              _id: caller._id.toString(),
              username: caller.username,
              displayName: caller.displayName,
              avatarUrl: caller.avatarUrl,
            },
            conversationId,
            callType,
          });
        }

        if (callback) {
          callback({
            status: presence.isOnline ? 'ringing' : 'calling',
            targetOnline: presence.isOnline,
            callId: callLog._id.toString(),
          });
        }
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // Group Calling Signaling
    socket.on('groupCall:initiate', async ({ conversationId, callType = 'audio' }, callback) => {
      try {
        const conv = await Conversation.findOne({
          _id: conversationId,
          participants: userId,
        });
        if (!conv || conv.type !== 'group') {
          if (callback) callback({ error: 'Group conversation not found' });
          return;
        }

        const caller = await User.findById(userId).select('username displayName avatarUrl');
        const otherMembers = conv.participants
          .map((p) => p.toString())
          .filter((id) => id !== userId);

        const callLog = await CallLog.create({
          conversationId,
          callerId: userId,
          isGroupCall: true,
          participantIds: [userId],
          callType,
          status: 'ringing',
        });

        const callId = callLog._id.toString();
        socket.join(`call:${callId}`);

        let onlineCount = 0;
        for (const memberId of otherMembers) {
          const presence = await getUserPresence(memberId);
          if (presence.isOnline) {
            onlineCount += 1;
            io.to(`user:${memberId}`).emit('groupCall:incoming', {
              callId,
              conversationId,
              groupName: conv.groupMeta?.name || 'Group Call',
              groupAvatar: conv.groupMeta?.avatarUrl || '',
              callType,
              caller: {
                _id: caller._id.toString(),
                username: caller.username,
                displayName: caller.displayName,
                avatarUrl: caller.avatarUrl,
              },
            });
          }
        }

        if (callback) {
          callback({
            status: onlineCount > 0 ? 'ringing' : 'calling',
            targetOnline: onlineCount > 0,
            callId,
          });
        }
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    socket.on('groupCall:join', async ({ callId, conversationId }) => {
      if (!callId) return;
      const roomName = `call:${callId}`;
      socket.join(roomName);
      await CallLog.findByIdAndUpdate(callId, {
        $addToSet: { participantIds: userId },
        $setOnInsert: {},
      }).catch(() => {});
      const log = await CallLog.findById(callId).catch(() => null);
      if (log && !log.startedAt) {
        log.startedAt = new Date();
        await log.save().catch(() => {});
      }

      socket.to(roomName).emit('groupCall:peer-joined', {
        callId,
        conversationId,
        peerUser: {
          _id: userId,
          username: socket.user.username,
          displayName: socket.user.displayName,
          avatarUrl: socket.user.avatarUrl,
        },
      });
    });

    socket.on('groupCall:leave', async ({ callId }) => {
      if (!callId) return;
      const roomName = `call:${callId}`;
      socket.to(roomName).emit('groupCall:peer-left', { callId, userId });
      socket.leave(roomName);

      const remaining = io.sockets.adapter.rooms.get(roomName)?.size || 0;
      if (remaining === 0) {
        try {
          const log = await CallLog.findById(callId);
          if (log && !log.endedAt) {
            const endedAt = new Date();
            log.endedAt = endedAt;
            log.durationSeconds = log.startedAt
              ? Math.max(0, Math.round((endedAt.getTime() - log.startedAt.getTime()) / 1000))
              : 0;
            log.status = log.startedAt ? 'completed' : 'missed';
            await log.save();
          }
        } catch {
          // safe catch
        }
      }
    });

    socket.on('call:accept', async ({ callerId, conversationId, callType, callId }) => {
      if (!callerId) return;
      if (callId) {
        await CallLog.findByIdAndUpdate(callId, { startedAt: new Date() }).catch(() => {});
      }
      io.to(`user:${callerId}`).emit('call:accepted', {
        accepterId: userId,
        conversationId,
        callType,
        callId,
      });
    });

    socket.on('call:reject', async ({ callerId, reason = 'Call declined', callId }) => {
      if (!callerId) return;
      if (callId) {
        await CallLog.findByIdAndUpdate(callId, { status: 'rejected', endedAt: new Date() }).catch(() => {});
      }
      io.to(`user:${callerId}`).emit('call:rejected', {
        rejectedBy: userId,
        reason,
      });
    });

    socket.on('call:offer', ({ targetUserId, offer }) => {
      if (!targetUserId || !offer) return;
      io.to(`user:${targetUserId}`).emit('call:offer', {
        fromUserId: userId,
        offer,
      });
    });

    socket.on('call:answer', ({ targetUserId, answer }) => {
      if (!targetUserId || !answer) return;
      io.to(`user:${targetUserId}`).emit('call:answer', {
        fromUserId: userId,
        answer,
      });
    });

    socket.on('call:ice-candidate', ({ targetUserId, candidate }) => {
      if (!targetUserId || !candidate) return;
      io.to(`user:${targetUserId}`).emit('call:ice-candidate', {
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('call:end', async ({ targetUserId, callId }) => {
      if (!targetUserId) return;
      if (callId) {
        try {
          const log = await CallLog.findById(callId);
          if (log) {
            const endedAt = new Date();
            const durationSeconds = log.startedAt
              ? Math.max(0, Math.round((endedAt.getTime() - log.startedAt.getTime()) / 1000))
              : 0;
            log.status = log.startedAt ? 'completed' : 'missed';
            log.endedAt = endedAt;
            log.durationSeconds = durationSeconds;
            await log.save();
          }
        } catch {
          // safe catch
        }
      }
      io.to(`user:${targetUserId}`).emit('call:ended', {
        fromUserId: userId,
      });
    });

    // Disconnect Handler
    socket.on('disconnect', async () => {
      console.log(`[Socket.IO] User disconnected: ${socket.user.username} (${socket.id})`);
      const { isOffline, lastSeen } = await setUserOffline(userId, socket.id);

      if (isOffline) {
        await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen });
        io.emit('presence:update', {
          userId,
          isOnline: false,
          lastSeen,
        });
      }
    });
  });

  return io;
};
