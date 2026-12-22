import { Chat } from '../models/Chat.js';
import { AppError } from '../middleware/errorHandler.js';
import { moderateMessage } from '../services/moderationService.js';
import { broadcastChat } from '../websocket/wsServer.js';

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;
const userWindows = new Map(); // userId -> number[]

export const checkChatRateLimit = (userId, now = Date.now()) => {
  const key = String(userId);
  const recent = (userWindows.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    userWindows.set(key, recent);
    return false;
  }
  recent.push(now);
  userWindows.set(key, recent);
  return true;
};

export const getChatMessages = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    if (!matchId) throw new AppError('Match ID is required', 400);

    const messages = await Chat.find({ matchId }).sort({ timestamp: -1 }).limit(50).lean();
    res.status(200).json({ matchId, messages: messages.reverse() });
  } catch (err) {
    next(err);
  }
};

export const postChatMessage = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!matchId) throw new AppError('Match ID is required', 400);
    if (!text || text.length > 500) {
      throw new AppError('Message text must be between 1 and 500 characters', 400);
    }

    if (!checkChatRateLimit(req.user._id)) {
      throw new AppError('Rate limit exceeded: max 5 messages per 10 seconds', 429);
    }

    const mod = moderateMessage(text);
    if (!mod.allowed) {
      throw new AppError(mod.reason, 422);
    }

    const message = await Chat.create({
      userId: req.user._id,
      matchId,
      username: req.user.name,
      text,
      timestamp: new Date(),
    });

    broadcastChat(matchId, message);
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
};
