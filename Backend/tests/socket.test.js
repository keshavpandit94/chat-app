import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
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

describe('Socket.IO Real-Time Messaging & Presence Integration Tests', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.disconnect();
    await mongoose.connect(uri);

    // Create two test users
    userA = await User.create({
      username: 'user_a',
      email: 'a@test.com',
      displayName: 'User A',
      passwordHash: 'dummy',
      recoveryKeyHash: 'dummy',
    });

    userB = await User.create({
      username: 'user_b',
      email: 'b@test.com',
      displayName: 'User B',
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

  it('should reject unauthenticated socket connection', async () => {
    await new Promise((resolve) => {
      const socket = Client(`http://localhost:${port}`, {
        auth: { token: 'invalid_token' },
        transports: ['websocket'],
      });

      socket.on('connect_error', (err) => {
        expect(err.message).toContain('Authentication error');
        socket.disconnect();
        resolve();
      });
    });
  });

  it('should authenticate user and exchange real-time messages with delivery receipts', async () => {
    // Create direct conversation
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

    // Register listener before emitting message:send
    const messagePromise = new Promise((resolve) => {
      clientB.on('message:new', ({ message }) => {
        expect(message.content).toBe('Hello from User A in real-time!');
        expect(message.senderId._id).toBe(userA._id.toString());
        resolve(message);
      });
    });

    const receiptPromise = new Promise((resolve) => {
      clientA.on('message:read_receipt', ({ messageIds }) => {
        resolve(messageIds);
      });
    });

    await new Promise((res) => clientA.emit('conversation:join', { conversationId: conversation._id.toString() }, res));
    await new Promise((res) => clientB.emit('conversation:join', { conversationId: conversation._id.toString() }, res));

    // Send message with ack callback
    const ack = await new Promise((resolve) => {
      clientA.emit('message:send', {
        conversationId: conversation._id.toString(),
        clientTempId: 'temp_unique_1',
        content: 'Hello from User A in real-time!',
        type: 'text',
      }, resolve);
    });

    const deliveredMessage = await messagePromise;
    expect(deliveredMessage).toBeDefined();

    clientB.emit('message:read', {
      conversationId: conversation._id.toString(),
      messageIds: [deliveredMessage._id],
    });

    const readMessageIds = await receiptPromise;
    expect(readMessageIds).toContain(deliveredMessage._id);

    clientA.disconnect();
    clientB.disconnect();
    await new Promise((res) => setTimeout(res, 200));
  }, 30000);
});
