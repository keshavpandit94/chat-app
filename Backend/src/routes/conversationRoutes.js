import express from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { z } from 'zod';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { MessageReceipt } from '../models/MessageReceipt.js';
import { User } from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

// 1. Get user's conversation list
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const userObjId = new mongoose.Types.ObjectId(req.userId);

    // Fetch conversations and aggregate unread counts in parallel
    const [conversations, unreadCounts] = await Promise.all([
      Conversation.find({
        participants: req.userId,
        deletedFor: { $ne: req.userId },
      })
        .populate('participants', '_id username displayName avatarUrl isOnline lastSeen')
        .populate({
          path: 'lastMessage',
          select: '_id content senderId type createdAt attachments',
          populate: { path: 'senderId', select: '_id username displayName' },
        })
        .sort({ lastMessageAt: -1 })
        .lean(),
      MessageReceipt.aggregate([
        {
          $match: {
            userId: userObjId,
            status: { $in: ['sent', 'delivered'] },
          },
        },
        {
          $group: {
            _id: '$conversationId',
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const unreadMap = new Map(unreadCounts.map((u) => [u._id.toString(), u.count]));

    const conversationList = conversations.map((conv) => {
      const convIdStr = conv._id.toString();
      const isArchived = conv.archivedBy?.some((id) => id.toString() === req.userId) || false;
      const isMuted = conv.mutedBy?.some((m) => m.userId.toString() === req.userId) || false;

      return {
        ...conv,
        unreadCount: unreadMap.get(convIdStr) || 0,
        isArchived,
        isMuted,
      };
    });

    res.status(200).json({ success: true, conversations: conversationList });
  } catch (error) {
    next(error);
  }
});

// 2. Create or Get Direct Conversation
router.post('/direct', authenticateToken, async (req, res, next) => {
  try {
    const { targetUserId } = req.body;

    if (!targetUserId || targetUserId === req.userId) {
      return res.status(400).json({ success: false, message: 'Invalid target user' });
    }

    const [currentUser, targetUser] = await Promise.all([
      User.findById(req.userId).select('blockedUsers'),
      User.findById(targetUserId).select('blockedUsers settings'),
    ]);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Target user not found' });
    }

    const isBlocked =
      currentUser?.blockedUsers?.some((id) => id.toString() === targetUserId) ||
      targetUser.blockedUsers?.some((id) => id.toString() === req.userId);
    if (isBlocked) {
      return res.status(403).json({ success: false, message: 'Cannot start chat with a blocked user' });
    }

    let conversation = await Conversation.findOne({
      type: 'direct',
      participants: { $all: [req.userId, targetUserId], $size: 2 },
    }).populate('participants', '_id username displayName avatarUrl isOnline lastSeen');

    if (!conversation) {
      conversation = await Conversation.create({
        type: 'direct',
        participants: [req.userId, targetUserId],
      });
      conversation = await Conversation.findById(conversation._id).populate(
        'participants',
        '_id username displayName avatarUrl isOnline lastSeen'
      );
    }

    res.status(200).json({ success: true, conversation });
  } catch (error) {
    next(error);
  }
});

// 3. Create Group Conversation
const createGroupSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(60),
    description: z.string().max(300).optional(),
    avatarUrl: z.string().optional(),
    memberIds: z.array(z.string()).min(1),
  }),
});

router.post('/group', authenticateToken, validateRequest(createGroupSchema), async (req, res, next) => {
  try {
    const { name, description = '', avatarUrl = '', memberIds } = req.body;
    const allMembers = Array.from(new Set([req.userId, ...memberIds]));

    const inviteCode = crypto.randomBytes(6).toString('hex');

    const conversation = await Conversation.create({
      type: 'group',
      participants: allMembers,
      groupMeta: {
        name,
        description,
        avatarUrl,
        creatorId: req.userId,
        admins: [req.userId],
        moderators: [],
        inviteCode,
        permissions: {
          membersCanSendMessages: true,
          membersCanAddOthers: true,
          membersCanEditGroupInfo: false,
        },
      },
    });

    const populated = await Conversation.findById(conversation._id).populate(
      'participants',
      '_id username displayName avatarUrl isOnline lastSeen'
    );

    res.status(201).json({ success: true, conversation: populated });
  } catch (error) {
    next(error);
  }
});

// 4. Update Group Meta
router.patch('/:id/group', authenticateToken, async (req, res, next) => {
  try {
    const { name, description, avatarUrl, permissions } = req.body;
    const conversation = await Conversation.findOne({ _id: req.params.id, type: 'group' });

    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const isAdmin = conversation.groupMeta.admins.some((id) => id.toString() === req.userId);
    const canEdit = conversation.groupMeta.permissions.membersCanEditGroupInfo || isAdmin;

    if (!canEdit) {
      return res.status(403).json({ success: false, message: 'Not authorized to edit group settings' });
    }

    if (name) conversation.groupMeta.name = name;
    if (description !== undefined) conversation.groupMeta.description = description;
    if (avatarUrl !== undefined) conversation.groupMeta.avatarUrl = avatarUrl;
    if (permissions && isAdmin) {
      conversation.groupMeta.permissions = {
        ...conversation.groupMeta.permissions,
        ...permissions,
      };
    }

    await conversation.save();
    res.status(200).json({ success: true, conversation });
  } catch (error) {
    next(error);
  }
});

// 5. Add Members to Group
router.post('/:id/members', authenticateToken, async (req, res, next) => {
  try {
    const { memberIds } = req.body;
    const conversation = await Conversation.findOne({ _id: req.params.id, type: 'group' });

    if (!conversation) return res.status(404).json({ success: false, message: 'Group not found' });

    const isAdmin = conversation.groupMeta.admins.some((id) => id.toString() === req.userId);
    if (!isAdmin && !conversation.groupMeta.permissions.membersCanAddOthers) {
      return res.status(403).json({ success: false, message: 'Permission denied' });
    }

    memberIds.forEach((id) => {
      if (!conversation.participants.some((p) => p.toString() === id)) {
        conversation.participants.push(id);
      }
    });

    await conversation.save();
    const updated = await Conversation.findById(conversation._id).populate(
      'participants',
      '_id username displayName avatarUrl isOnline lastSeen'
    );
    res.status(200).json({ success: true, conversation: updated });
  } catch (error) {
    next(error);
  }
});

// 6. Leave / Remove Member from Group
router.delete('/:id/members/:targetUserId', authenticateToken, async (req, res, next) => {
  try {
    const { id, targetUserId } = req.params;
    const conversation = await Conversation.findOne({ _id: id, type: 'group' });

    if (!conversation) return res.status(404).json({ success: false, message: 'Group not found' });

    const isSelfLeaving = req.userId === targetUserId;
    const isAdmin = conversation.groupMeta.admins.some((a) => a.toString() === req.userId);

    if (!isSelfLeaving && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Permission denied' });
    }

    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== targetUserId
    );
    conversation.groupMeta.admins = conversation.groupMeta.admins.filter(
      (a) => a.toString() !== targetUserId
    );

    // If creator leaves, transfer to next admin or participant
    if (conversation.groupMeta.creatorId.toString() === targetUserId && conversation.participants.length > 0) {
      conversation.groupMeta.creatorId = conversation.participants[0];
      if (!conversation.groupMeta.admins.includes(conversation.participants[0])) {
        conversation.groupMeta.admins.push(conversation.participants[0]);
      }
    }

    await conversation.save();
    res.status(200).json({ success: true, message: 'Member removed or left group' });
  } catch (error) {
    next(error);
  }
});

// 7. Toggle Archive / Mute
router.patch('/:id/archive', authenticateToken, async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ success: false, message: 'Not found' });

    const index = conversation.archivedBy.findIndex((id) => id.toString() === req.userId);
    if (index > -1) {
      conversation.archivedBy.splice(index, 1);
    } else {
      conversation.archivedBy.push(req.userId);
    }

    await conversation.save();
    res.status(200).json({ success: true, isArchived: index === -1 });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/mute', authenticateToken, async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ success: false, message: 'Not found' });

    const index = conversation.mutedBy.findIndex((m) => m.userId.toString() === req.userId);
    if (index > -1) {
      conversation.mutedBy.splice(index, 1);
    } else {
      conversation.mutedBy.push({ userId: req.userId, until: null });
    }

    await conversation.save();
    res.status(200).json({ success: true, isMuted: index === -1 });
  } catch (error) {
    next(error);
  }
});

// 8. Join by Invite Code
router.post('/join/:inviteCode', authenticateToken, async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({
      type: 'group',
      'groupMeta.inviteCode': req.params.inviteCode,
    });

    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Invalid or expired invite link' });
    }

    if (!conversation.participants.some((p) => p.toString() === req.userId)) {
      conversation.participants.push(req.userId);
      await conversation.save();
    }

    res.status(200).json({ success: true, conversationId: conversation._id });
  } catch (error) {
    next(error);
  }
});

// 9. Update Member Role (Promote to Admin / Demote to Member)
router.patch('/:id/members/:targetUserId/role', authenticateToken, async (req, res, next) => {
  try {
    const { id, targetUserId } = req.params;
    const { role } = req.body; // 'admin' | 'member'
    const conversation = await Conversation.findOne({ _id: id, type: 'group' });

    if (!conversation) return res.status(404).json({ success: false, message: 'Group not found' });

    const isAdmin = conversation.groupMeta.admins.some((a) => a.toString() === req.userId);
    if (!isAdmin) {
      return res.status(403).json({ success: false, message: 'Only admins can modify member roles' });
    }

    if (role === 'admin') {
      if (!conversation.groupMeta.admins.some((a) => a.toString() === targetUserId)) {
        conversation.groupMeta.admins.push(targetUserId);
      }
    } else {
      // Cannot demote original creator
      if (conversation.groupMeta.creatorId.toString() === targetUserId) {
        return res.status(400).json({ success: false, message: 'Cannot demote the group creator' });
      }
      conversation.groupMeta.admins = conversation.groupMeta.admins.filter(
        (a) => a.toString() !== targetUserId
      );
    }

    await conversation.save();
    const updated = await Conversation.findById(conversation._id).populate(
      'participants',
      '_id username displayName avatarUrl isOnline lastSeen'
    );
    res.status(200).json({ success: true, conversation: updated, message: `Member role updated to ${role}` });
  } catch (error) {
    next(error);
  }
});

// 10. Delete Conversation or Group
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    if (conversation.type === 'group') {
      const isAdmin = conversation.groupMeta.admins.some((a) => a.toString() === req.userId);
      if (!isAdmin) {
        return res.status(403).json({ success: false, message: 'Only group admins can delete the group' });
      }
      // Delete all messages in group
      await Message.deleteMany({ conversationId: conversation._id });
      await Conversation.findByIdAndDelete(conversation._id);
      return res.status(200).json({ success: true, message: 'Group deleted successfully' });
    } else {
      // Direct conversation: Mark as deleted for this user
      if (!conversation.deletedFor.includes(req.userId)) {
        conversation.deletedFor.push(req.userId);
        await conversation.save();
      }
      return res.status(200).json({ success: true, message: 'Chat removed from your list' });
    }
  } catch (error) {
    next(error);
  }
});

// 11. Clear Messages for Conversation
router.delete('/:id/clear', authenticateToken, async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    // Mark messages as deleted for this user
    await Message.updateMany(
      { conversationId: conversation._id },
      { $addToSet: { deletedForUsers: req.userId } }
    );

    res.status(200).json({ success: true, message: 'Chat history cleared' });
  } catch (error) {
    next(error);
  }
});

// 12. Regenerate Group Invite Link
router.post('/:id/invite/regenerate', authenticateToken, async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({ _id: req.params.id, type: 'group' });
    if (!conversation) return res.status(404).json({ success: false, message: 'Group not found' });

    const isAdmin = conversation.groupMeta.admins.some((a) => a.toString() === req.userId);
    if (!isAdmin) {
      return res.status(403).json({ success: false, message: 'Only admins can regenerate invite links' });
    }

    conversation.groupMeta.inviteCode = crypto.randomBytes(6).toString('hex');
    if (req.body?.expiresInHours) {
      conversation.groupMeta.inviteExpiresAt = new Date(Date.now() + Number(req.body.expiresInHours) * 3600 * 1000);
    } else {
      conversation.groupMeta.inviteExpiresAt = undefined;
    }

    await conversation.save();
    res.status(200).json({
      success: true,
      inviteCode: conversation.groupMeta.inviteCode,
      inviteExpiresAt: conversation.groupMeta.inviteExpiresAt,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
