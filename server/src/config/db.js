import mongoose from 'mongoose';
import dns from 'node:dns';
import { env } from './env.js';

if (env.forcePublicDns) {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

const PLACEHOLDER_MARKER = '<';

export const connectDB = async () => {
  const uri = env.mongodbUri.trim();

  if (!uri || uri.includes(PLACEHOLDER_MARKER)) {
    console.warn('[db] MONGODB_URI is not configured. Starting server without DB.');
    return false;
  }

  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
  return true;
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

export const getDBStatus = () => {
  const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  return states[mongoose.connection.readyState] || 'unknown';
};
