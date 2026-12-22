import mongoose from 'mongoose';

export const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chatapp';
    const conn = await mongoose.connect(mongoUri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 4000,
    });
    console.log(`[MongoDB] Connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      console.error(`[MongoDB] Fatal production connection error: ${error.message}`);
      throw error;
    }

    console.warn(`[MongoDB] Local/remote connection to ${process.env.MONGO_URI || '127.0.0.1:27017'} failed (${error.message}).`);
    console.log('[MongoDB] Booting fallback in-memory MongoDB instance for local development...');
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create();
      const inMemoryUri = mongod.getUri() + 'chatapp';
      const conn = await mongoose.connect(inMemoryUri, {
        autoIndex: true,
      });
      console.log(`[MongoDB] In-Memory Database connected successfully: ${inMemoryUri}`);
      return conn;
    } catch (inMemErr) {
      console.error('[MongoDB] In-Memory fallback failed:', inMemErr.message);
      throw error;
    }
  }
};
