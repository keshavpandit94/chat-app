import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { app } from '../src/server.js';

let mongoServer;

describe('Authentication & User Flow Integration Tests', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.disconnect();
    await mongoose.connect(uri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  let savedRecoveryKey = '';
  let accessToken = '';

  it('should register a new user and return a cryptographic recovery key without sending any email', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        username: 'alice_test',
        email: 'alice@test.com',
        displayName: 'Alice Test',
        password: 'Password1234!',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.recoveryKey).toBeDefined();
    expect(res.body.recoveryKey.split('-').length).toBe(8);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.username).toBe('alice_test');
    expect(res.body.user.passwordHash).toBeUndefined(); // Sensitive fields stripped

    savedRecoveryKey = res.body.recoveryKey;
  });

  it('should prevent registration with duplicate username or email', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        username: 'alice_test',
        email: 'another@test.com',
        displayName: 'Alice Test Duplicate',
        password: 'Password1234!',
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('Username is already taken');
  });

  it('should login with valid credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'alice_test',
        password: 'Password1234!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();

    accessToken = res.body.accessToken;
  });

  it('should reject login with invalid password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'alice_test',
        password: 'WrongPassword!',
      });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials');
  });

  it('should reset password using emergency recovery key without needing email delivery', async () => {
    const res = await request(app)
      .post('/api/v1/auth/reset-password-recovery')
      .send({
        identifier: 'alice_test',
        recoveryKey: savedRecoveryKey,
        newPassword: 'BrandNewPassword999!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.newRecoveryKey).toBeDefined();

    // Verify login with new password
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'alice_test',
        password: 'BrandNewPassword999!',
      });

    expect(loginRes.status).toBe(200);
  });

  it('should access protected profile route with token', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('alice_test');
  });

  it('should reject unauthorized requests to protected routes', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });
});
