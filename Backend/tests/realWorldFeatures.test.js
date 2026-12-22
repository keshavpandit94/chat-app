import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../src/server.js';
import { User } from '../src/models/User.js';
import { Report } from '../src/models/Report.js';
import { generateTotpSecret, generateTotpAtCounter, verifyTotpToken, buildOtpAuthUri } from '../src/utils/totp.js';

let mongoServer;

describe('Real-World Features (TOTP 2FA, Report Persistence, Admin Moderation)', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.connection.close();
    if (mongoServer) await mongoServer.stop();
  });

  it('generates and verifies RFC 6238 TOTP tokens', () => {
    const secret = generateTotpSecret();
    const counter = Math.floor(Date.now() / 1000 / 30);
    const code = generateTotpAtCounter(secret, counter);

    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpToken(secret, code)).toBe(true);
    expect(verifyTotpToken(secret, '000000')).toBe(false);
    expect(buildOtpAuthUri('alice', secret)).toContain('otpauth://totp/');
  });

  it('persists safety reports and restricts admin moderation endpoints to admins', async () => {
    const regUser = await request(app).post('/api/v1/auth/register').send({
      username: 'regular_mod_test',
      email: 'regular_mod_test@example.com',
      password: 'Password123!',
      displayName: 'Regular User',
    });
    expect(regUser.status).toBe(201);
    const userToken = regUser.body.accessToken;

    const regTarget = await request(app).post('/api/v1/auth/register').send({
      username: 'target_mod_test',
      email: 'target_mod_test@example.com',
      password: 'Password123!',
      displayName: 'Target User',
    });
    const targetId = regTarget.body.user._id;

    // Submit report
    const reportRes = await request(app)
      .post('/api/v1/users/report')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        targetId,
        targetType: 'user',
        reason: 'Spam behavior',
        details: 'Sending unsolicited links',
      });
    expect(reportRes.status).toBe(201);
    expect(reportRes.body.reportId).toBeTruthy();

    const savedReport = await Report.findById(reportRes.body.reportId);
    expect(savedReport).toBeTruthy();
    expect(savedReport.status).toBe('open');

    // Non-admin blocked from /admin/reports
    const forbiddenRes = await request(app)
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbiddenRes.status).toBe(403);

    // Promote user to admin and verify admin routes + suspension
    await User.findByIdAndUpdate(regUser.body.user._id, { role: 'admin' });

    const adminReports = await request(app)
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${userToken}`);
    expect(adminReports.status).toBe(200);
    expect(adminReports.body.reports.length).toBeGreaterThanOrEqual(1);

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${targetId}/suspend`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ isSuspended: true });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.user.isSuspended).toBe(true);

    // Suspended user cannot log in
    const suspendedLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'target_mod_test',
      password: 'Password123!',
    });
    expect(suspendedLogin.status).toBe(403);
  });
});
