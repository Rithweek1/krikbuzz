import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

export const getBucketForRuns = (runs) => {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
};

export const calculatePoints = (predictedBucket, actualBucket) => {
  const p = BUCKETS.indexOf(predictedBucket);
  const a = BUCKETS.indexOf(actualBucket);
  if (p === -1 || a === -1) return 0;
  const diff = Math.abs(p - a);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
};

export const isOverLocked = (match, innings, over) => {
  if (innings < match.innings) return true;
  if (innings > match.innings) return false;
  const activeOver = Math.floor((match.legalBalls || 0) / 6);
  if (over < activeOver) return true;
  if (over > activeOver) return false;
  return (match.legalBalls || 0) > activeOver * 6 || Boolean(match.currentOverStarted);
};

export const scoreCompletedOver = async (matchId, cycle, innings, over) => {
  const balls = await Ball.find({ matchId, cycle, innings, over }).select('runs').lean();
  const totalRuns = balls.reduce((sum, b) => sum + (b.runs || 0), 0);
  const actualBucket = getBucketForRuns(totalRuns);

  const pending = await Prediction.find({ matchId, cycle, innings, over, status: 'pending' });
  for (const pred of pending) {
    const points = calculatePoints(pred.bucket, actualBucket);
    pred.points = points;
    pred.actualRuns = totalRuns;
    pred.actualBucket = actualBucket;
    pred.status = points === 10 ? 'won' : points === 3 ? 'partial' : 'lost';
    await pred.save();
  }

  return { cycle, innings, over, totalRuns, actualBucket, scored: pending.length };
};

export const getLeaderboardData = async (matchId) =>
  Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        predictions: { $sum: 1 },
        correct: { $sum: { $cond: [{ $eq: ['$status', 'won'] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      },
    },
    { $sort: { points: -1, correct: -1, predictions: 1 } },
    { $limit: 50 },
    {
      $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' },
    },
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        userId: '$_id',
        name: { $ifNull: ['$user.name', 'Fan'] },
        points: 1,
        predictions: 1,
        correct: 1,
        pending: 1,
      },
    },
  ]);

export const getMyPredictionsData = async (matchId, userId) =>
  Prediction.find({ matchId, userId }).sort({ createdAt: -1 }).limit(30).lean();
