import { Router } from 'express';
import { getMatchBalls, getMatches, simulateNextBall } from '../controllers/matchController.js';
import { createPrediction, getLeaderboard, getMyPredictions } from '../controllers/predictionController.js';
import { getChatMessages, postChatMessage } from '../controllers/chatController.js';
import { askMatch } from '../controllers/askController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import {
  getPushPublicKey,
  subscribeToPush,
  unsubscribeFromPush,
} from '../controllers/pushController.js';
const router = Router();
router.get('/push/vapid-public-key', getPushPublicKey);
router.post('/push/subscribe', authenticate, subscribeToPush);
router.post('/push/unsubscribe', authenticate, unsubscribeFromPush);

router.get('/', getMatches);
router.get('/:id/balls', getMatchBalls);
router.post('/:id/simulate', authenticate, requireAdmin, simulateNextBall);
router.post('/:id/predictions', authenticate, createPrediction);
router.get('/:id/predictions/me', authenticate, getMyPredictions);
router.get('/:id/leaderboard', getLeaderboard);
router.get('/:id/chat', getChatMessages);
router.post('/:id/chat', authenticate, postChatMessage);
router.post('/:id/ask', askMatch);

export default router;
