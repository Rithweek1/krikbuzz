import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, trim: true },
    cycle: { type: Number, default: 1, min: 1 },
    seq: { type: Number, required: true, min: 1 },
    innings: { type: Number, required: true, min: 1, max: 2 },
    over: { type: Number, required: true, min: 0 },
    ball: { type: Number, required: true, min: 0, max: 6 },
    runs: { type: Number, required: true, default: 0, min: 0 },
    batterRuns: { type: Number, required: true, default: 0, min: 0 },
    extras: { type: Number, required: true, default: 0, min: 0 },
    extraType: { type: String, enum: ['wide', 'noball', null], default: null },
    isLegal: { type: Boolean, required: true, default: true },
    wickets: { type: Number, required: true, default: 0, min: 0 },
    dismissalType: { type: String, enum: ['bowled', 'caught', 'lbw', null], default: null },
    batter: { type: String, trim: true, default: null },
    bowler: { type: String, trim: true, default: null },
    commentary: { type: String, trim: true, default: '' },
    commentarySource: { type: String, enum: ['fallback', 'ai'], default: 'fallback' },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1 });
ballSchema.index({ matchId: 1, timestamp: -1 });

export const Ball = mongoose.model('Ball', ballSchema);
