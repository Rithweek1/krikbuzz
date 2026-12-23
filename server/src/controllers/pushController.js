import { PushSubscription } from '../models/PushSubscription.js';
import { AppError } from '../middleware/errorHandler.js';
import { getVapidPublicKey } from '../services/pushService.js';

export const getPushPublicKey = (_req, res) => {
  const publicKey = getVapidPublicKey();

  if (!publicKey) {
    return res.status(503).json({
      message: 'Push notifications are not configured on the server',
    });
  }

  return res.status(200).json({ publicKey });
};

export const subscribeToPush = async (req, res, next) => {
  try {
    const { matchId, subscription } = req.body || {};

    if (
      typeof matchId !== 'string' ||
      !matchId.trim() ||
      !subscription?.endpoint ||
      !subscription?.keys?.p256dh ||
      !subscription?.keys?.auth
    ) {
      throw new AppError('Valid match ID and push subscription are required', 400);
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      {
        userId: req.user._id,
        matchId: matchId.trim(),
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    res.status(201).json({ message: 'Push notifications enabled' });
  } catch (err) {
    next(err);
  }
};

export const unsubscribeFromPush = async (req, res, next) => {
  try {
    const { endpoint } = req.body || {};

    if (typeof endpoint !== 'string' || !endpoint.trim()) {
      throw new AppError('Subscription endpoint is required', 400);
    }

    await PushSubscription.deleteOne({
      userId: req.user._id,
      endpoint: endpoint.trim(),
    });

    res.status(200).json({ message: 'Push notifications disabled' });
  } catch (err) {
    next(err);
  }
};