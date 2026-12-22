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
  return match.legalBalls > over * 6;
};

export const scoreCompletedOver = async (matchId, innings, over) => {
  const balls = await Ball.find({ matchId, innings, over }).select('runs').lean();
  const totalRuns = balls.reduce((sum, b) => sum + (b.runs || 0), 0);
  const actualBucket = getBucketForRuns(totalRuns);

  const pending = await Prediction.find({ matchId, innings, over, status: 'pending' });
  for (const pred of pending) {
    const points = calculatePoints(pred.bucket, actualBucket);
    pred.points = points;
    pred.status = points === 10 ? 'won' : 'lost';
    await pred.save();
  }

  return { innings, over, totalRuns, actualBucket, scored: pending.length };
};
