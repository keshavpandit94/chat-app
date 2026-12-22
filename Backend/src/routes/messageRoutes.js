import express from 'express';
import { Message } from '../models/Message.js';
import { Conversation } from '../models/Conversation.js';
import { MessageReceipt } from '../models/MessageReceipt.js';
import { User } from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

const emitConversationEvent = async (conversationId, event, payload) => {
  try {
    const { io } = await import('../server.js');
    if (io) {
      io.to(`conv:${conversationId}`).emit(event, payload);
    }
  } catch (e) {
    console.warn(`[Message API] Socket broadcast warning (${event}):`, e.message);
  }
};

// 0. Send message via REST API (fallback / HTTP message posting)
router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId, clientTempId, content = '', type = 'text', attachments = [], replyTo = null, forwardFrom = null } = req.body;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: req.userId,
    });

    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Unauthorized or conversation not found' });
    }

    if (conversation.type === 'direct') {
      const otherId = conversation.participants.find((p) => p.toString() !== req.userId);
      if (otherId) {
        const [sender, receiver] = await Promise.all([
          User.findById(req.userId).select('blockedUsers'),
          User.findById(otherId).select('blockedUsers'),
        ]);
        const senderBlocked = sender?.blockedUsers?.some((id) => id.toString() === otherId.toString());
        const receiverBlocked = receiver?.blockedUsers?.some((id) => id.toString() === req.userId);
        if (senderBlocked || receiverBlocked) {
          return res.status(403).json({ success: false, message: 'Cannot send message to a blocked contact' });
        }
      }
    } else if (conversation.type === 'group') {
      const isAdmin = conversation.groupMeta?.admins?.some((id) => id.toString() === req.userId);
      if (!isAdmin && conversation.groupMeta?.permissions?.membersCanSendMessages === false) {
        return res.status(403).json({ success: false, message: 'Only admins can send messages in this group' });
      }
    }

    let message = null;
    if (clientTempId) {
      message = await Message.findOne({ conversationId, clientTempId });
    }

    if (!message) {
      message = await Message.create({
        conversationId,
        senderId: req.userId,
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

      const receiptPromises = conversation.participants.map((pId) => {
        const isSender = pId.toString() === req.userId;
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

    const populated = await Message.findById(message._id)
      .populate('senderId', '_id username displayName avatarUrl')
      .populate({
        path: 'replyTo',
        select: '_id content senderId type attachments',
        populate: { path: 'senderId', select: '_id username displayName' },
      })
      .lean();

    // Broadcast in real-time via Socket.IO if available
    try {
      const { io } = await import('../server.js');
      if (io) {
        io.to(`conv:${conversationId}`).emit('message:new', {
          conversationId,
          message: populated,
        });

        conversation.participants.forEach((participantId) => {
          const pIdStr = participantId.toString();
          io.to(`user:${pIdStr}`).emit('message:new', {
            conversationId,
            message: populated,
          });
          io.to(`user:${pIdStr}`).emit('conversation:updated', {
            conversationId,
            lastMessage: populated,
            lastMessageAt: message.createdAt,
          });
        });
      }
    } catch (e) {
      console.warn('[Message API] Socket broadcast warning:', e.message);
    }

    res.status(201).json({ success: true, message: populated });
  } catch (error) {
    next(error);
  }
});

// 1. Get paginated messages for conversation
router.get('/conversation/:conversationId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { limit = 40, before } = req.query;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: req.userId,
    });

    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Unauthorized or conversation not found' });
    }

    const query = {
      conversationId,
      deletedForUsers: { $ne: req.userId },
    };

    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    const messages = await Message.find(query)
      .populate('senderId', '_id username displayName avatarUrl')
      .populate({
        path: 'replyTo',
        select: '_id content senderId type attachments',
        populate: { path: 'senderId', select: '_id username displayName' },
      })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit, 10))
      .lean();

    // Fetch receipts for read status using lean query
    const messageIds = messages.map((m) => m._id);
    const receipts = await MessageReceipt.find({
      messageId: { $in: messageIds },
    }).lean();

    res.status(200).json({
      success: true,
      messages: messages.reverse(),
      receipts,
      hasMore: messages.length === parseInt(limit, 10),
    });
  } catch (error) {
    next(error);
  }
});

// 2. Edit message
router.patch('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Message content cannot be empty' });
    }

    const message = await Message.findOne({ _id: req.params.id, senderId: req.userId, deletedForEveryone: false });

    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found or unauthorized' });
    }

    message.editHistory.push({ content: message.content, editedAt: new Date() });
    message.content = content.trim();
    message.isEdited = true;
    await message.save();

    await emitConversationEvent(message.conversationId.toString(), 'message:edited', {
      messageId: message._id.toString(),
      conversationId: message.conversationId.toString(),
      content: message.content,
      isEdited: true,
    });

    res.status(200).json({ success: true, message });
  } catch (error) {
    next(error);
  }
});

// 3. Delete message
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { deleteForEveryone = false } = req.body || {};
    const message = await Message.findById(req.params.id);

    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    if (deleteForEveryone) {
      if (message.senderId.toString() !== req.userId) {
        return res.status(403).json({ success: false, message: 'Can only delete own message for everyone' });
      }
      message.deletedForEveryone = true;
      message.content = 'This message was deleted';
      message.attachments = [];
      message.isPinned = false;
      await message.save();

      await emitConversationEvent(message.conversationId.toString(), 'message:deleted', {
        messageId: message._id.toString(),
        conversationId: message.conversationId.toString(),
        deleteForEveryone: true,
        content: message.content,
      });
    } else {
      if (!message.deletedForUsers.includes(req.userId)) {
        message.deletedForUsers.push(req.userId);
        await message.save();
      }
    }

    res.status(200).json({ success: true, message: 'Deleted successfully' });
  } catch (error) {
    next(error);
  }
});

// 4. Pin/Unpin message
router.patch('/:id/pin', authenticateToken, async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    const conversation = await Conversation.findOne({
      _id: message.conversationId,
      participants: req.userId,
    });

    if (!conversation) return res.status(403).json({ success: false, message: 'Unauthorized' });

    message.isPinned = !message.isPinned;
    await message.save();

    if (message.isPinned) {
      if (!conversation.pinnedMessageIds.some((id) => id.toString() === message._id.toString())) {
        conversation.pinnedMessageIds.push(message._id);
      }
    } else {
      conversation.pinnedMessageIds = conversation.pinnedMessageIds.filter(
        (id) => id.toString() !== message._id.toString()
      );
    }
    await conversation.save();

    await emitConversationEvent(message.conversationId.toString(), 'message:pin_updated', {
      messageId: message._id.toString(),
      conversationId: message.conversationId.toString(),
      isPinned: message.isPinned,
    });

    res.status(200).json({ success: true, isPinned: message.isPinned });
  } catch (error) {
    next(error);
  }
});

// 5. Media Gallery for conversation
router.get('/conversation/:conversationId/media', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const mediaMessages = await Message.find({
      conversationId,
      'attachments.0': { $exists: true },
      deletedForEveryone: false,
      deletedForUsers: { $ne: req.userId },
    })
      .select('attachments createdAt type senderId')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, media: mediaMessages });
  } catch (error) {
    next(error);
  }
});

// 6. Search messages in conversation
router.get('/conversation/:conversationId/search', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { q } = req.query;

    if (!q || typeof q !== 'string') {
      return res.status(200).json({ success: true, messages: [] });
    }

    const regex = new RegExp(q.trim(), 'i');
    const messages = await Message.find({
      conversationId,
      content: regex,
      deletedForEveryone: false,
      deletedForUsers: { $ne: req.userId },
    })
      .populate('senderId', '_id username displayName avatarUrl')
      .sort({ createdAt: -1 })
      .limit(50);

    res.status(200).json({ success: true, messages });
  } catch (error) {
    next(error);
  }
});

export default router;
