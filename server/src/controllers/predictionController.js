import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { AppError } from '../middleware/errorHandler.js';
import { BUCKETS, getLeaderboardData, getMyPredictionsData, isOverLocked } from '../services/predictionService.js';

const parseStrictInt = (val) => {
  if (val === '' || val === null || val === undefined) return NaN;
  return Number(val);
};

export const createPrediction = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    const innings = parseStrictInt(req.body?.innings);
    const over = parseStrictInt(req.body?.over);
    const bucket = typeof req.body?.bucket === 'string' ? req.body.bucket.trim() : '';

    if (!matchId) throw new AppError('Match ID is required', 400);
    if (!Number.isInteger(innings) || (innings !== 1 && innings !== 2)) {
      throw new AppError('Innings must be 1 or 2', 400);
    }
    if (!Number.isInteger(over) || over < 0 || over >= 20) {
      throw new AppError('Over must be an integer between 0 and 19', 400);
    }
    if (!BUCKETS.includes(bucket)) {
      throw new AppError(`Bucket must be one of: ${BUCKETS.join(', ')}`, 400);
    }

    const match = await Match.findOne({ matchId }).lean();
    if (!match) throw new AppError('Match not found', 404);
    const cycle = match.cycle ?? 1;

    if (isOverLocked(match, innings, over)) {
      throw new AppError(`Predictions are locked for innings ${innings}, over ${over}`, 409);
    }

    const existing = await Prediction.findOne({ userId: req.user._id, matchId, cycle, innings, over })
      .select('_id')
      .lean();
    if (existing) {
      throw new AppError('You already submitted a prediction for this over', 409);
    }

    const prediction = await Prediction.create({
      userId: req.user._id,
      matchId,
      cycle,
      innings,
      over,
      bucket,
      points: 0,
      status: 'pending',
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
};

export const getLeaderboard = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    if (!matchId) throw new AppError('Match ID is required', 400);
    const leaderboard = await getLeaderboardData(matchId);
    res.status(200).json({ matchId, leaderboard });
  } catch (err) {
    next(err);
  }
};

export const getMyPredictions = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    if (!matchId) throw new AppError('Match ID is required', 400);
    const predictions = await getMyPredictionsData(matchId, req.user._id);
    res.status(200).json({ matchId, predictions });
  } catch (err) {
    next(err);
  }
};
