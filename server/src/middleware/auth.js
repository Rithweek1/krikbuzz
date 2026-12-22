import { User } from '../models/User.js';
import { sanitizeUser, verifyAuthToken } from '../services/authService.js';
import { AppError } from './errorHandler.js';

export const authenticate = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token is required', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication token is required', 401);
    }

    const payload = verifyAuthToken(token);
    if (!payload?.sub) {
      throw new AppError('Invalid authentication token', 401);
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError('User account no longer exists', 401);
    }

    req.user = sanitizeUser(user);
    next();
  } catch (err) {
    next(err);
  }
};

export const requireAdmin = (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }
  if (req.user.role !== 'admin') {
    return next(new AppError('Admin access required', 403));
  }
  return next();
};
