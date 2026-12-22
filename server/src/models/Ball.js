import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: [true, 'matchId is required'],
      trim: true,
    },
    seq: {
      type: Number,
      required: [true, 'seq is required'],
      min: 1,
    },
    innings: {
      type: Number,
      required: [true, 'innings is required'],
      min: 1,
      max: 2,
    },
    over: {
      type: Number,
      required: [true, 'over is required'],
      min: 0,
    },
    ball: {
      type: Number,
      required: [true, 'ball is required'],
      min: 0,
      max: 6,
    },
    runs: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    batterRuns: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    extras: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    wickets: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    commentary: {
      type: String,
      trim: true,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, timestamp: -1 });
ballSchema.index({ matchId: 1, innings: 1, over: 1 });

export const Ball = mongoose.model('Ball', ballSchema);
