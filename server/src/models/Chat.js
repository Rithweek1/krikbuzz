import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
    matchId: {
      type: String,
      required: [true, 'matchId is required'],
      trim: true,
    },
    username: {
      type: String,
      required: [true, 'username is required'],
      trim: true,
      maxlength: 80,
    },
    text: {
      type: String,
      required: [true, 'text is required'],
      trim: true,
      minlength: 1,
      maxlength: 500,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

chatSchema.index({ matchId: 1, timestamp: -1 });

export const Chat = mongoose.model('Chat', chatSchema);
