import { Chat } from '../models/Chat.js';
import { AppError } from '../middleware/errorHandler.js';
import { moderateMessage } from '../services/moderationService.js';
import { checkDistributedRateLimit, publishEvent } from '../services/pubsub.js';

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;
const userWindows = new Map();

const pruneTimer = setInterval(() => {
  const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
  for (const [key, timestamps] of userWindows.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) userWindows.delete(key);
    else userWindows.set(key, active);
  }
}, 60_000);
if (typeof pruneTimer.unref === 'function') pruneTimer.unref();

export const checkChatRateLimit = async (userId, now = Date.now()) => {
  const key = `krikbuzz:rl:chat:${userId}`;
  const distributed = await checkDistributedRateLimit(key, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS);
  if (distributed !== null) return distributed;

  const memKey = String(userId);
  const recent = (userWindows.get(memKey) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    userWindows.set(memKey, recent);
    return false;
  }
  recent.push(now);
  userWindows.set(memKey, recent);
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

    if (!(await checkChatRateLimit(req.user._id))) {
      throw new AppError('Rate limit exceeded: max 5 messages per 10 seconds', 429);
    }

    const mod = await moderateMessage(text);
    if (!mod.allowed) {
      throw new AppError(mod.reason || 'Message blocked by moderation', 422);
    }

    const message = await Chat.create({
      userId: req.user._id,
      matchId,
      username: req.user.name,
      text,
      timestamp: new Date(),
    });

    const payload = message.toObject ? message.toObject() : message;
    publishEvent({ type: 'chat', matchId, message: payload });
    res.status(201).json({ message: payload });
  } catch (err) {
    next(err);
  }
};
