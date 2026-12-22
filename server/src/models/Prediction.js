import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    matchId: { type: String, required: true, trim: true },
    cycle: { type: Number, default: 1, min: 1 },
    innings: { type: Number, required: true, min: 1, max: 2 },
    over: { type: Number, required: true, min: 0 },
    bucket: { type: String, required: true, trim: true },
    points: { type: Number, default: 0, min: 0 },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, default: null },
    status: { type: String, enum: ['pending', 'won', 'partial', 'lost'], default: 'pending', required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

predictionSchema.index(
  { userId: 1, matchId: 1, cycle: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1, status: 1 });
predictionSchema.index({ userId: 1, matchId: 1, createdAt: -1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
