import express from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

router.get('/check-username', async (req, res, next) => {
  try {
    const { username } = req.query;
    if (!username || typeof username !== 'string' || username.length < 3) {
      return res.status(400).json({ success: false, message: 'Invalid username query' });
    }

    const user = await User.findOne({ username: username.toLowerCase() });
    res.status(200).json({
      success: true,
      available: !user,
      username: username.toLowerCase(),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/search', authenticateToken, async (req, res, next) => {
  try {
    const query = req.query.q || '';
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(200).json({ success: true, users: [] });
    }

    const regex = new RegExp(query.trim(), 'i');
    const users = await User.find({
      _id: { $ne: req.userId },
      $or: [{ username: regex }, { displayName: regex }],
    })
      .select('_id username displayName avatarUrl bio isOnline lastSeen')
      .limit(20);

    res.status(200).json({ success: true, users });
  } catch (error) {
    next(error);
  }
});

const profileUpdateSchema = z.object({
  body: z.object({
    displayName: z.string().min(1).max(50).optional(),
    bio: z.string().max(160).optional(),
    theme: z.enum(['dark', 'light', 'system']).optional(),
    avatarUrl: z.string().url().or(z.literal('')).optional(),
    settings: z
      .object({
        allowDirectMessages: z.boolean().optional(),
        readReceiptsEnabled: z.boolean().optional(),
        lastSeenVisibility: z.enum(['everyone', 'contacts', 'nobody']).optional(),
        onlineStatusVisibility: z.enum(['everyone', 'nobody']).optional(),
        avatarVisibility: z.enum(['everyone', 'contacts', 'nobody']).optional(),
        mediaUploadQuality: z.enum(['compressed', 'original']).optional(),
        autoDownloadMedia: z.boolean().optional(),
      })
      .optional(),
  }),
});

router.patch(
  '/profile',
  authenticateToken,
  validateRequest(profileUpdateSchema),
  async (req, res, next) => {
    try {
      const updates = req.body;
      const user = await User.findById(req.userId);

      if (updates.displayName !== undefined) user.displayName = updates.displayName;
      if (updates.bio !== undefined) user.bio = updates.bio;
      if (updates.theme !== undefined) user.theme = updates.theme;
      if (updates.avatarUrl !== undefined) user.avatarUrl = updates.avatarUrl;
      if (updates.settings) {
        user.settings = {
          ...user.settings.toObject?.() || user.settings,
          ...updates.settings,
        };
      }

      await user.save();
      res.status(200).json({ success: true, user: user.toSafeObject() });
    } catch (error) {
      next(error);
    }
  }
);

// Toggle Block User
router.post('/block/:targetUserId', authenticateToken, async (req, res, next) => {
  try {
    const { targetUserId } = req.params;
    if (targetUserId === req.userId) {
      return res.status(400).json({ success: false, message: 'Cannot block yourself' });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const isBlocked = user.blockedUsers?.some((id) => id.toString() === targetUserId);
    if (isBlocked) {
      user.blockedUsers = user.blockedUsers.filter((id) => id.toString() !== targetUserId);
    } else {
      user.blockedUsers.push(targetUserId);
    }

    await user.save();
    res.status(200).json({
      success: true,
      isBlocked: !isBlocked,
      message: !isBlocked ? 'User blocked successfully' : 'User unblocked successfully',
    });
  } catch (error) {
    next(error);
  }
});

// Report User or Group
router.post('/report', authenticateToken, async (req, res, next) => {
  try {
    const { z } = await import('zod');
    const { Report } = await import('../models/Report.js');
    const schema = z.object({
      targetId: z.string().min(1),
      targetType: z.enum(['user', 'group', 'message']),
      reason: z.string().min(2).max(200),
      details: z.string().max(1000).optional().default(''),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.errors[0]?.message || 'Invalid report payload',
      });
    }

    const report = await Report.create({
      reporter: req.userId,
      targetId: parsed.data.targetId,
      targetType: parsed.data.targetType,
      reason: parsed.data.reason,
      details: parsed.data.details,
    });

    res.status(201).json({
      success: true,
      reportId: report._id,
      message: 'Report received and logged for safety review.',
    });
  } catch (error) {
    next(error);
  }
});

// Regenerate Emergency Recovery Key
router.post('/regenerate-recovery-key', authenticateToken, async (req, res, next) => {
  try {
    const { generateRecoveryKey, hashPassword } = await import('../utils/crypto.js');
    const { rawKey, formattedKey } = generateRecoveryKey();
    const keyHash = await hashPassword(rawKey);

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.recoveryKeyHash = keyHash;
    await user.save();

    res.status(200).json({
      success: true,
      recoveryKey: formattedKey,
      message: 'New recovery key issued successfully',
    });
  } catch (error) {
    next(error);
  }
});

// Delete Account Permanently
router.delete('/account', authenticateToken, async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required to delete your account' });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { verifyPassword } = await import('../utils/crypto.js');
    const isValid = await verifyPassword(user.passwordHash, password);
    if (!isValid) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    const [{ Session }, { Conversation }, { MessageReceipt }] = await Promise.all([
      import('../models/Session.js'),
      import('../models/Conversation.js'),
      import('../models/MessageReceipt.js'),
    ]);

    await Promise.all([
      Session.deleteMany({ userId: req.userId }),
      MessageReceipt.deleteMany({ userId: req.userId }),
      Conversation.updateMany(
        { participants: req.userId },
        {
          $pull: {
            participants: req.userId,
            'groupMeta.admins': req.userId,
            'groupMeta.moderators': req.userId,
          },
        }
      ),
      User.findByIdAndDelete(req.userId),
    ]);

    res.clearCookie('refreshToken', { httpOnly: true, sameSite: 'strict' });
    res.status(200).json({ success: true, message: 'Account permanently deleted' });
  } catch (error) {
    next(error);
  }
});

export default router;
