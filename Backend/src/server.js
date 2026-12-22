import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import { connectDB } from './config/db.js';
import { initSocketServer } from './socket/socketServer.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import mediaRoutes from './routes/mediaRoutes.js';
import callRoutes from './routes/callRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();
const server = http.createServer(app);

// Trust reverse proxy (Nginx / Load Balancer) for accurate rate limiting & req.ip
app.set('trust proxy', 1);

const rawClientUrls = process.env.CLIENT_URL || 'http://localhost:5173';
const allowedOrigins = rawClientUrls.split(',').map((u) => u.trim()).filter(Boolean);
const corsOrigin = allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins;

// Security & Parsing Middlewares
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploads serving
const uploadDir = process.env.UPLOAD_DIR || './uploads';
app.use('/uploads', express.static(path.resolve(uploadDir)));

// Rate Limiting
app.use('/api', apiLimiter);

// API v1 Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/conversations', conversationRoutes);
app.use('/api/v1/messages', messageRoutes);
app.use('/api/v1/media', mediaRoutes);
app.use('/api/v1/calls', callRoutes);
app.use('/api/v1/admin', adminRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Global Error Handler
app.use(errorHandler);

// Real-Time Socket Server
export const io = initSocketServer(server, corsOrigin);

// Server Startup
const PORT = process.env.PORT || 5001;
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

export const startServer = async () => {
  try {
    if (process.env.NODE_ENV === 'production') {
      const accessSecret = process.env.JWT_ACCESS_SECRET || '';
      const refreshSecret = process.env.JWT_REFRESH_SECRET || '';
      if (accessSecret.length < 32 || refreshSecret.length < 32) {
        throw new Error(
          'Production startup aborted: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must each be at least 32 characters.'
        );
      }
    }

    await connectDB();

    server.listen(PORT, HOST, () => {
      console.log(`[Express] Server running on ${HOST}:${PORT}`);
      console.log(`[Express] API Ready at http://${HOST}:${PORT}/api/v1`);
    });

    const shutdown = async (signal) => {
      console.log(`[Express] Received ${signal}. Closing server gracefully...`);
      io.close();
      server.close(async () => {
        await mongoose.connection.close().catch(() => {});
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    return server;
  } catch (error) {
    console.error('[Server Startup Error]', error);
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export { app, server };
