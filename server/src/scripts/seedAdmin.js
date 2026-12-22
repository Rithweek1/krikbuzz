import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const seedAdmin = async () => {
  const email = env.adminEmail.trim().toLowerCase();
  const password = env.adminPassword;
  const name = env.adminName.trim() || 'Admin';

  if (!email || email.includes('<') || !EMAIL_REGEX.test(email)) {
    throw new Error('Set a valid ADMIN_EMAIL in your environment before running seed:admin.');
  }
  if (!password || password.includes('<') || password.length < 6) {
    throw new Error('Set ADMIN_PASSWORD (min 6 characters) in your environment before running seed:admin.');
  }

  const connected = await connectDB();
  if (!connected) {
    throw new Error('Set a valid MONGODB_URI in your environment before running seed:admin.');
  }

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  const admin = await User.findOneAndUpdate(
    { email },
    {
      $set: {
        name,
        email,
        password: hashedPassword,
        role: 'admin',
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
  );

  console.log(`[seed] Admin account ready: ${admin.email} (role: ${admin.role})`);
};

try {
  await seedAdmin();
} catch (err) {
  console.error('[seed] Failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
