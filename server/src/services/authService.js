import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const getJwtSecret = () => {
  const secret = env.jwtSecret.trim();
  if (!secret || secret.includes('<')) {
    throw new AppError('JWT_SECRET is not configured on the server', 500);
  }
  return secret;
};

export const signAuthToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: env.jwtExpiresIn }
  );

export const verifyAuthToken = (token) => jwt.verify(token, getJwtSecret());

export const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

export const buildAuthResponse = (user) => ({
  token: signAuthToken(user),
  user: sanitizeUser(user),
});
