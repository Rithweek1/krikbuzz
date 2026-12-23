import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw) =>
  (raw || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  clientOrigins: parseOrigins(process.env.CLIENT_URL),
  mongodbUri: process.env.MONGODB_URI || '',
  redisUrl: (process.env.REDIS_URL || '').trim(),
  enableSimulator: process.env.ENABLE_SIMULATOR !== 'false',
  forcePublicDns: process.env.FORCE_PUBLIC_DNS === 'true',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  adminName: process.env.ADMIN_NAME || 'Admin',
 vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
vapidSubject: process.env.VAPID_SUBJECT || '',
};
