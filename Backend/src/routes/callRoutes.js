import express from 'express';
import { CallLog } from '../models/CallLog.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get call history for a conversation
router.get('/conversation/:conversationId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const logs = await CallLog.find({
      conversationId,
      $or: [{ callerId: req.userId }, { calleeId: req.userId }, { participantIds: req.userId }],
    })
      .populate('callerId', '_id username displayName avatarUrl')
      .populate('calleeId', '_id username displayName avatarUrl')
      .populate('conversationId', '_id type groupMeta')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.status(200).json({ success: true, callLogs: logs });
  } catch (error) {
    next(error);
  }
});

// Get recent calls for current user
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const logs = await CallLog.find({
      $or: [{ callerId: req.userId }, { calleeId: req.userId }, { participantIds: req.userId }],
    })
      .populate('callerId', '_id username displayName avatarUrl')
      .populate('calleeId', '_id username displayName avatarUrl')
      .populate('conversationId', '_id type groupMeta')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.status(200).json({ success: true, callLogs: logs });
  } catch (error) {
    next(error);
  }
});

export default router;
