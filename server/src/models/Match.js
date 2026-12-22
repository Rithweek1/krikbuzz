import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: [true, 'matchId is required'],
      unique: true,
      trim: true,
    },
    teamA: {
      type: String,
      required: [true, 'teamA is required'],
      trim: true,
    },
    teamB: {
      type: String,
      required: [true, 'teamB is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'completed'],
      default: 'upcoming',
      required: true,
    },
    innings: {
      type: Number,
      default: 1,
      min: 1,
      max: 2,
    },
    runs: {
      type: Number,
      default: 0,
      min: 0,
    },
    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentOver: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentInnings: {
      type: Number,
      default: 1,
      min: 1,
      max: 2,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

matchSchema.index({ status: 1, createdAt: -1 });

export const Match = mongoose.model('Match', matchSchema);
