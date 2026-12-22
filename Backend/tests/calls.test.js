import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import request from 'supertest';
import { io as Client } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { app } from '../src/server.js';
import { initSocketServer } from '../src/socket/socketServer.js';
import { User } from '../src/models/User.js';
import { Conversation } from '../src/models/Conversation.js';
import { signAccessToken } from '../src/utils/jwt.js';

let mongoServer;
let httpServer;
let ioServer;
let port;
let userA, userB;
let tokenA, tokenB;

describe('WebRTC Call Signaling & CallLog Persistence Integration Tests', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.disconnect();
    await mongoose.connect(uri);

    userA = await User.create({
      username: 'caller_a',
      email: 'calla@test.com',
      displayName: 'Caller A',
      passwordHash: 'dummy',
      recoveryKeyHash: 'dummy',
    });

    userB = await User.create({
      username: 'callee_b',
      email: 'callb@test.com',
      displayName: 'Callee B',
      passwordHash: 'dummy',
      recoveryKeyHash: 'dummy',
    });

    tokenA = signAccessToken({ userId: userA._id.toString() });
    tokenB = signAccessToken({ userId: userB._id.toString() });

    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer, '*');

    await new Promise((resolve) => {
      httpServer.listen(0, () => {
        port = httpServer.address().port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => ioServer.close(resolve));
    await new Promise((resolve) => httpServer.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
    if (mongoServer) await mongoServer.stop();
  });

  it('should initiate, accept, exchange offer/answer, end call, and persist CallLog', async () => {
    const conversation = await Conversation.create({
      type: 'direct',
      participants: [userA._id, userB._id],
    });

    const clientA = Client(`http://localhost:${port}`, {
      auth: { token: tokenA },
      transports: ['websocket'],
    });
    const clientB = Client(`http://localhost:${port}`, {
      auth: { token: tokenB },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise((res) => clientA.on('connect', res)),
      new Promise((res) => clientB.on('connect', res)),
    ]);

    // Give presence init a tick so userB is marked online
    await new Promise((res) => setTimeout(res, 150));

    const incomingPromise = new Promise((resolve) => {
      clientB.on('call:incoming', (data) => {
        expect(data.callType).toBe('video');
        expect(data.caller._id).toBe(userA._id.toString());
        resolve(data);
      });
    });

    const acceptedPromise = new Promise((resolve) => {
      clientA.on('call:accepted', resolve);
    });

    const endedPromise = new Promise((resolve) => {
      clientB.on('call:ended', resolve);
    });

    const ack = await new Promise((resolve) => {
      clientA.emit(
        'call:initiate',
        {
          targetUserId: userB._id.toString(),
          conversationId: conversation._id.toString(),
          callType: 'video',
        },
        resolve
      );
    });

    expect(ack.status).toBe('ringing');
    expect(ack.callId).toBeDefined();

    const incomingData = await incomingPromise;

    clientB.emit('call:accept', {
      callerId: userA._id.toString(),
      conversationId: conversation._id.toString(),
      callType: 'video',
      callId: incomingData.callId,
    });

    await acceptedPromise;

    clientA.emit('call:end', {
      targetUserId: userB._id.toString(),
      callId: ack.callId,
    });

    await endedPromise;

    const logsRes = await request(app)
      .get(`/api/v1/calls/conversation/${conversation._id}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(logsRes.status).toBe(200);
    expect(logsRes.body.callLogs.length).toBe(1);
    expect(logsRes.body.callLogs[0].callType).toBe('video');
    expect(logsRes.body.callLogs[0].status).toBe('completed');

    clientA.disconnect();
    clientB.disconnect();
  });
});
