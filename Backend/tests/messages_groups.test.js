import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { app } from '../src/server.js';
import { User } from '../src/models/User.js';
import { signAccessToken } from '../src/utils/jwt.js';

let mongoServer;
let userA, userB, userC;
let tokenA, tokenB, tokenC;

describe('Messages, Groups, Pinning & Blocking Integration Tests', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.disconnect();
    await mongoose.connect(uri);

    userA = await User.create({
      username: 'group_admin',
      email: 'admin@test.com',
      displayName: 'Group Admin',
      passwordHash: 'dummy',
      recoveryKeyHash: 'dummy',
    });
    userB = await User.create({
      username: 'group_member',
      email: 'member@test.com',
      displayName: 'Group Member',
      passwordHash: 'dummy',
      recoveryKeyHash: 'dummy',
    });
    userC = await User.create({
      username: 'invite_user',
      email: 'invite@test.com',
      displayName: 'Invite User',
      passwordHash: 'dummy',
      recoveryKeyHash: 'dummy',
    });

    tokenA = signAccessToken({ userId: userA._id.toString() });
    tokenB = signAccessToken({ userId: userB._id.toString() });
    tokenC = signAccessToken({ userId: userC._id.toString() });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  let groupId = '';
  let inviteCode = '';
  let messageId = '';

  it('should create a group, promote/demote member, and join via regenerated invite link', async () => {
    const createRes = await request(app)
      .post('/api/v1/conversations/group')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Engineering Squad',
        description: 'Phase 1 Squad',
        memberIds: [userB._id.toString()],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.conversation.groupMeta.name).toBe('Engineering Squad');
    groupId = createRes.body.conversation._id;

    // Promote userB to admin
    const promoteRes = await request(app)
      .patch(`/api/v1/conversations/${groupId}/members/${userB._id}/role`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ role: 'admin' });

    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.conversation.groupMeta.admins).toContain(userB._id.toString());

    // Regenerate invite link
    const regenRes = await request(app)
      .post(`/api/v1/conversations/${groupId}/invite/regenerate`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ expiresInHours: 24 });

    expect(regenRes.status).toBe(200);
    expect(regenRes.body.inviteCode).toBeDefined();
    inviteCode = regenRes.body.inviteCode;

    // User C joins via invite code
    const joinRes = await request(app)
      .post(`/api/v1/conversations/join/${inviteCode}`)
      .set('Authorization', `Bearer ${tokenC}`);

    expect(joinRes.status).toBe(200);
    expect(joinRes.body.conversationId).toBe(groupId);
  });

  it('should send, edit, search, and toggle pin cleanly without double-toggling', async () => {
    const sendRes = await request(app)
      .post('/api/v1/messages')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        conversationId: groupId,
        content: 'Initial architecture message',
        type: 'text',
      });

    expect(sendRes.status).toBe(201);
    messageId = sendRes.body.message._id;

    // Edit message
    const editRes = await request(app)
      .patch(`/api/v1/messages/${messageId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: 'Updated architecture message' });

    expect(editRes.status).toBe(200);
    expect(editRes.body.message.isEdited).toBe(true);
    expect(editRes.body.message.content).toBe('Updated architecture message');

    // Search message
    const searchRes = await request(app)
      .get(`/api/v1/messages/conversation/${groupId}/search?q=architecture`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.messages.length).toBe(1);

    // Pin message -> true
    const pinRes1 = await request(app)
      .patch(`/api/v1/messages/${messageId}/pin`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(pinRes1.status).toBe(200);
    expect(pinRes1.body.isPinned).toBe(true);

    // Unpin message -> false
    const pinRes2 = await request(app)
      .patch(`/api/v1/messages/${messageId}/pin`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(pinRes2.status).toBe(200);
    expect(pinRes2.body.isPinned).toBe(false);
  });

  it('should block a user and prevent them from creating direct chats or sending messages', async () => {
    // Create direct chat first
    const directRes = await request(app)
      .post('/api/v1/conversations/direct')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ targetUserId: userC._id.toString() });

    expect(directRes.status).toBe(200);
    const directId = directRes.body.conversation._id;

    // User A blocks User C
    const blockRes = await request(app)
      .post(`/api/v1/users/block/${userC._id}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(blockRes.status).toBe(200);
    expect(blockRes.body.isBlocked).toBe(true);

    // User C attempts to message User A -> 403
    const blockedMsgRes = await request(app)
      .post('/api/v1/messages')
      .set('Authorization', `Bearer ${tokenC}`)
      .send({
        conversationId: directId,
        content: 'Should be blocked',
        type: 'text',
      });

    expect(blockedMsgRes.status).toBe(403);
  });

  it('should delete message for me or for everyone, and permanently delete an account with password verification', async () => {
    // Register a disposable user to test full account deletion
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        username: 'delete_me_user',
        email: 'deleteme@test.com',
        displayName: 'Delete Me',
        password: 'StrongPassword123!',
      });

    expect(regRes.status).toBe(201);
    const tempToken = regRes.body.accessToken;

    // Delete message for me
    const delForMeRes = await request(app)
      .delete(`/api/v1/messages/${messageId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ deleteForEveryone: false });
    expect(delForMeRes.status).toBe(200);

    // Delete message for everyone by sender
    const delForAllRes = await request(app)
      .delete(`/api/v1/messages/${messageId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ deleteForEveryone: true });
    expect(delForAllRes.status).toBe(200);

    // Wrong password rejected for account deletion
    const badDelRes = await request(app)
      .delete('/api/v1/users/account')
      .set('Authorization', `Bearer ${tempToken}`)
      .send({ password: 'WrongPassword!' });
    expect(badDelRes.status).toBe(401);

    // Valid password permanently deletes account
    const okDelRes = await request(app)
      .delete('/api/v1/users/account')
      .set('Authorization', `Bearer ${tempToken}`)
      .send({ password: 'StrongPassword123!' });
    expect(okDelRes.status).toBe(200);
    expect(okDelRes.body.success).toBe(true);

    // Deleted user can no longer access /me
    const meAfterRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(meAfterRes.status).toBe(401);
  });
});
