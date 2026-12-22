import { AppError } from '../middleware/errorHandler.js';
import { answerMatchQuestion } from '../services/askMatchService.js';

export const askMatch = async (req, res, next) => {
  try {
    const matchId = (req.params.id || '').trim();
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!matchId) throw new AppError('Match ID is required', 400);
    if (!question) throw new AppError('Question is required', 400);

    const result = await answerMatchQuestion(matchId, question);
    res.status(200).json({ matchId, question, ...result });
  } catch (err) {
    next(err);
  }
};
