import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { buildAuthResponse } from '../services/authService.js';

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

export const signup = async (req, res, next) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || name.length < 2 || name.length > 80) {
      throw new AppError('Name must be between 2 and 80 characters', 400);
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      throw new AppError('Please provide a valid email address', 400);
    }
    if (password.length < 6) {
      throw new AppError('Password must be at least 6 characters', 400);
    }

    const existing = await User.findOne({ email }).select('_id').lean();
    if (existing) {
      throw new AppError('An account with this email already exists', 409);
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    // Public signup always assigns the 'fan' role regardless of request body.
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: 'fan',
    });

    res.status(201).json(buildAuthResponse(user));
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !EMAIL_REGEX.test(email)) {
      throw new AppError('Please provide a valid email address', 400);
    }
    if (!password) {
      throw new AppError('Password is required', 400);
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }

    res.status(200).json(buildAuthResponse(user));
  } catch (err) {
    next(err);
  }
};

export const getMe = (req, res) => {
  res.status(200).json({ user: req.user });
};
