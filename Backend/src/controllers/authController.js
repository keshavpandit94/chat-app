import crypto from 'crypto';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import {
  hashPassword,
  verifyPassword,
  generateRecoveryKey,
  hashRecoveryKey,
  verifyRecoveryKey,
} from '../utils/crypto.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { generateTotpSecret, verifyTotpToken, buildOtpAuthUri } from '../utils/totp.js';

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const REFRESH_COOKIE_NAME = 'refreshToken';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: process.env.COOKIE_SECURE === 'true' ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export const register = async (req, res, next) => {
  try {
    const { username, email, password, displayName } = req.body;

    const existingUser = await User.findOne({
      $or: [{ username: username.toLowerCase() }, { email: email.toLowerCase() }],
    });

    if (existingUser) {
      if (existingUser.username === username.toLowerCase()) {
        return res.status(409).json({ success: false, message: 'Username is already taken' });
      }
      return res.status(409).json({ success: false, message: 'Email is already registered' });
    }

    const passwordHash = await hashPassword(password);
    const rawRecoveryKey = generateRecoveryKey();
    const recoveryKeyHash = await hashRecoveryKey(rawRecoveryKey);

    const user = await User.create({
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      displayName: displayName || username,
      passwordHash,
      recoveryKeyHash,
    });

    const accessToken = signAccessToken({ userId: user._id.toString() });
    const refreshToken = signRefreshToken({ userId: user._id.toString() });

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Session.create({
      userId: user._id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: req.headers['user-agent'] || 'Unknown Device',
      ipAddress: req.ip || req.connection.remoteAddress || 'Unknown IP',
      expiresAt,
    });

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, COOKIE_OPTIONS);

    res.status(201).json({
      success: true,
      message: 'Account created successfully. Secure your Recovery Key now!',
      user: user.toSafeObject(),
      recoveryKey: rawRecoveryKey,
      accessToken,
      refreshToken,
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { identifier, password, totpCode } = req.body; // identifier can be username or email

    const user = await User.findOne({
      $or: [
        { username: identifier.toLowerCase() },
        { email: identifier.toLowerCase() },
      ],
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended by an administrator.',
      });
    }

    const isMatch = await verifyPassword(user.passwordHash, password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (user.isTwoFactorEnabled) {
      if (!totpCode) {
        return res.status(200).json({
          success: false,
          requiresTwoFactor: true,
          message: 'Enter the 6-digit code from your authenticator app.',
        });
      }
      if (!verifyTotpToken(user.totpSecret, totpCode)) {
        return res.status(401).json({
          success: false,
          message: 'Invalid authenticator 2FA code.',
        });
      }
    }

    const accessToken = signAccessToken({ userId: user._id.toString() });
    const refreshToken = signRefreshToken({ userId: user._id.toString() });

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Session.create({
      userId: user._id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: req.headers['user-agent'] || 'Unknown Device',
      ipAddress: req.ip || req.connection.remoteAddress || 'Unknown IP',
      expiresAt,
    });

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, COOKIE_OPTIONS);

    res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      user: user.toSafeObject(),
      accessToken,
      refreshToken,
    });
  } catch (error) {
    next(error);
  }
};

export const refreshTokenHandler = async (req, res, next) => {
  try {
    const incomingRefreshToken = req.cookies[REFRESH_COOKIE_NAME] || req.body.refreshToken;

    if (!incomingRefreshToken) {
      return res.status(401).json({ success: false, message: 'No refresh token provided' });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(incomingRefreshToken);
    } catch {
      return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
    }

    const tokenHash = hashToken(incomingRefreshToken);
    const session = await Session.findOne({
      userId: decoded.userId,
      refreshTokenHash: tokenHash,
      isValid: true,
    });

    if (!session) {
      // Token reuse detection! Revoke all sessions for security
      await Session.updateMany({ userId: decoded.userId }, { isValid: false });
      res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: COOKIE_OPTIONS.httpOnly,
        secure: COOKIE_OPTIONS.secure,
        sameSite: COOKIE_OPTIONS.sameSite,
      });
      return res.status(403).json({
        success: false,
        message: 'Suspicious activity detected. All active sessions have been invalidated.',
      });
    }

    // Invalidate old session
    session.isValid = false;
    await session.save();

    // Rotate refresh token
    const newAccessToken = signAccessToken({ userId: decoded.userId });
    const newRefreshToken = signRefreshToken({ userId: decoded.userId });

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Session.create({
      userId: decoded.userId,
      refreshTokenHash: hashToken(newRefreshToken),
      userAgent: req.headers['user-agent'] || session.userAgent,
      ipAddress: req.ip || req.connection.remoteAddress || session.ipAddress,
      expiresAt,
    });

    res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, COOKIE_OPTIONS);

    res.status(200).json({
      success: true,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    const incomingRefreshToken = req.cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (incomingRefreshToken) {
      const tokenHash = hashToken(incomingRefreshToken);
      await Session.deleteOne({ refreshTokenHash: tokenHash });
    }
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: COOKIE_OPTIONS.httpOnly,
      secure: COOKIE_OPTIONS.secure,
      sameSite: COOKIE_OPTIONS.sameSite,
    });
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

export const resetPasswordWithRecoveryKey = async (req, res, next) => {
  try {
    const { identifier, recoveryKey, newPassword } = req.body;

    const user = await User.findOne({
      $or: [
        { username: identifier.toLowerCase() },
        { email: identifier.toLowerCase() },
      ],
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isValidKey = await verifyRecoveryKey(user.recoveryKeyHash, recoveryKey);
    if (!isValidKey) {
      return res.status(400).json({ success: false, message: 'Invalid recovery key' });
    }

    user.passwordHash = await hashPassword(newPassword);

    // Invalidate all existing sessions after recovery reset
    await Session.updateMany({ userId: user._id }, { isValid: false });

    // Generate new recovery key for future use
    const newRecoveryKey = generateRecoveryKey();
    user.recoveryKeyHash = await hashRecoveryKey(newRecoveryKey);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password reset successfully. A new recovery key has been issued.',
      newRecoveryKey,
    });
  } catch (error) {
    next(error);
  }
};

export const regenerateRecoveryKey = async (req, res, next) => {
  try {
    const { password } = req.body;
    const user = await User.findById(req.userId);

    const isMatch = await verifyPassword(user.passwordHash, password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    const newRecoveryKey = generateRecoveryKey();
    user.recoveryKeyHash = await hashRecoveryKey(newRecoveryKey);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'New recovery key generated successfully.',
      recoveryKey: newRecoveryKey,
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      user: req.user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

export const getSessions = async (req, res, next) => {
  try {
    const sessions = await Session.find({
      userId: req.userId,
      isValid: true,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      sessions,
    });
  } catch (error) {
    next(error);
  }
};

export const revokeSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    await Session.updateOne({ _id: sessionId, userId: req.userId }, { isValid: false });
    res.status(200).json({ success: true, message: 'Session revoked successfully' });
  } catch (error) {
    next(error);
  }
};


export const setupTwoFactor = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const secret = generateTotpSecret();
    user.totpSecret = secret;
    await user.save();

    res.status(200).json({
      success: true,
      secret,
      otpauthUri: buildOtpAuthUri(user.username, secret),
    });
  } catch (error) {
    next(error);
  }
};

export const verifyTwoFactorSetup = async (req, res, next) => {
  try {
    const { code } = req.body;
    const user = await User.findById(req.userId);
    if (!user || !user.totpSecret) {
      return res.status(400).json({ success: false, message: '2FA setup has not been initialized.' });
    }

    if (!verifyTotpToken(user.totpSecret, code)) {
      return res.status(400).json({ success: false, message: 'Invalid 6-digit authenticator code.' });
    }

    user.isTwoFactorEnabled = true;
    await user.save();

    res.status(200).json({
      success: true,
      user: user.toSafeObject(),
      message: 'Two-factor authentication enabled.',
    });
  } catch (error) {
    next(error);
  }
};

export const disableTwoFactor = async (req, res, next) => {
  try {
    const { password } = req.body;
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const isMatch = await verifyPassword(user.passwordHash, password || '');
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect password.' });
    }

    user.isTwoFactorEnabled = false;
    user.totpSecret = '';
    await user.save();

    res.status(200).json({
      success: true,
      user: user.toSafeObject(),
      message: 'Two-factor authentication disabled.',
    });
  } catch (error) {
    next(error);
  }
};
