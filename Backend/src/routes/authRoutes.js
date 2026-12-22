import express from 'express';
import { z } from 'zod';
import {
  register,
  login,
  refreshTokenHandler,
  logout,
  resetPasswordWithRecoveryKey,
  regenerateRecoveryKey,
  getMe,
  getSessions,
  revokeSession,
  setupTwoFactor,
  verifyTwoFactorSetup,
  disableTwoFactor,
} from '../controllers/authController.js';
import { validateRequest } from '../middleware/validate.js';
import { authenticateToken } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

const registerSchema = z.object({
  body: z.object({
    username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/, 'Alphanumeric and underscores only'),
    email: z.string().email(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    displayName: z.string().min(1).max(50).optional(),
  }),
});

const loginSchema = z.object({
  body: z.object({
    identifier: z.string().min(1, 'Username or email required'),
    password: z.string().min(1, 'Password required'),
    totpCode: z.string().optional(),
  }),
});

const resetSchema = z.object({
  body: z.object({
    identifier: z.string().min(1, 'Username or email required'),
    recoveryKey: z.string().min(10, 'Valid recovery key required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  }),
});

router.post('/register', authLimiter, validateRequest(registerSchema), register);
router.post('/login', authLimiter, validateRequest(loginSchema), login);
router.post('/refresh', refreshTokenHandler);
router.post('/logout', logout);
router.post('/reset-password-recovery', authLimiter, validateRequest(resetSchema), resetPasswordWithRecoveryKey);

router.get('/me', authenticateToken, getMe);
router.get('/sessions', authenticateToken, getSessions);
router.delete('/sessions/:sessionId', authenticateToken, revokeSession);
router.post('/regenerate-recovery-key', authenticateToken, regenerateRecoveryKey);
router.post('/2fa/setup', authenticateToken, setupTwoFactor);
router.post('/2fa/verify', authenticateToken, verifyTwoFactorSetup);
router.post('/2fa/disable', authenticateToken, disableTwoFactor);

export default router;
