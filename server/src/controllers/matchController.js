import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { AppError } from '../middleware/errorHandler.js';
import { buildScoreboard } from '../utils/scoring.js';
import { DEMO_MATCH_ID, generateNextBall } from '../services/demoSimulator.js';

export const getMatches = async (_req, res, next) => {
  try {
    const matches = await Match.find().sort({ status: 1, createdAt: -1 }).lean();
    res.status(200).json({ matches: matches.map(buildScoreboard) });
  } catch (err) {
    next(err);
  }
};

export const getMatchBalls = async (req, res, next) => {
  try {
    const matchId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!matchId) throw new AppError('Match ID is required', 400);

    let since = 0;
    if (req.query.since !== undefined && req.query.since !== '') {
      const parsed = Number(req.query.since);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new AppError('Query parameter "since" must be a non-negative integer', 400);
      }
      since = parsed;
    }

    let balls;
    if (since === 0 && req.query.limit !== undefined) {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const latest = await Ball.find({ matchId }).sort({ seq: -1 }).limit(limit).lean();
      balls = latest.reverse();
    } else {
      balls = await Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean();
    }

    const latestSeq = balls.length > 0 ? balls[balls.length - 1].seq : since;
    res.status(200).json({ matchId, since, count: balls.length, latestSeq, balls });
  } catch (err) {
    next(err);
  }
};

export const simulateNextBall = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    if (matchId !== DEMO_MATCH_ID) {
      throw new AppError(`Simulation is only supported for match "${DEMO_MATCH_ID}"`, 400);
    }
    const result = await generateNextBall(Math.random, { skipLock: true });
    if (!result) throw new AppError('Simulation busy, please retry', 409);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};
