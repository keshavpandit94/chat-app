import express from 'express';
import { z } from 'zod';
import { authenticateToken, requireAdmin } from '../middleware/auth.js';
import { Report } from '../models/Report.js';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { Session } from '../models/Session.js';

const router = express.Router();

router.use(authenticateToken, requireAdmin);

// Platform overview metrics
router.get('/stats', async (req, res, next) => {
  try {
    const [totalUsers, suspendedUsers, totalGroups, totalMessages, openReports] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isSuspended: true }),
      Conversation.countDocuments({ type: 'group' }),
      Message.countDocuments({ isDeletedForEveryone: { $ne: true } }),
      Report.countDocuments({ status: { $in: ['open', 'reviewing'] } }),
    ]);

    res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        suspendedUsers,
        totalGroups,
        totalMessages,
        openReports,
      },
    });
  } catch (error) {
    next(error);
  }
});

// List safety reports
router.get('/reports', async (req, res, next) => {
  try {
    const { status = 'all', page = 1, limit = 25 } = req.query;
    const query = status !== 'all' ? { status } : {};
    const skip = (Math.max(1, Number(page)) - 1) * Math.min(100, Number(limit));

    const [reports, total] = await Promise.all([
      Report.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Math.min(100, Number(limit)))
        .populate('reporter', 'username displayName avatarUrl')
        .populate('reviewedBy', 'username displayName'),
      Report.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      reports,
      total,
    });
  } catch (error) {
    next(error);
  }
});

// Update report status
router.patch('/reports/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
      resolutionNote: z.string().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.errors[0]?.message || 'Invalid report update',
      });
    }

    const report = await Report.findByIdAndUpdate(
      req.params.id,
      {
        status: parsed.data.status,
        resolutionNote: parsed.data.resolutionNote,
        reviewedBy: req.userId,
      },
      { new: true }
    )
      .populate('reporter', 'username displayName avatarUrl')
      .populate('reviewedBy', 'username displayName');

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    res.status(200).json({ success: true, report });
  } catch (error) {
    next(error);
  }
});

// List users for moderation
router.get('/users', async (req, res, next) => {
  try {
    const { q = '', limit = 30 } = req.query;
    const query = q
      ? {
          $or: [
            { username: { $regex: q, $options: 'i' } },
            { displayName: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } },
          ],
        }
      : {};

    const users = await User.find(query)
      .select('username displayName email role isSuspended isOnline lastSeen createdAt avatarUrl')
      .sort({ createdAt: -1 })
      .limit(Math.min(100, Number(limit)));

    res.status(200).json({ success: true, users });
  } catch (error) {
    next(error);
  }
});

// Suspend or unsuspend a user
router.patch('/users/:id/suspend', async (req, res, next) => {
  try {
    if (req.params.id === req.userId) {
      return res.status(400).json({ success: false, message: 'You cannot suspend your own admin account.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const nextSuspended =
      typeof req.body?.isSuspended === 'boolean' ? req.body.isSuspended : !target.isSuspended;
    target.isSuspended = nextSuspended;
    await target.save();

    if (nextSuspended) {
      await Session.deleteMany({ userId: target._id });
    }

    res.status(200).json({
      success: true,
      user: target.toSafeObject(),
      message: nextSuspended ? 'User suspended and active sessions revoked.' : 'User unsuspended.',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
