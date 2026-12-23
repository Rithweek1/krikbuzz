import * as webpush from 'web-push';
import { env } from '../config/env.js';
import { PushSubscription } from '../models/PushSubscription.js';

let vapidConfigured = false;

if (
  env.vapidPublicKey &&
  env.vapidPrivateKey &&
  env.vapidSubject
) {
  webpush.setVapidDetails(
    env.vapidSubject,
    env.vapidPublicKey,
    env.vapidPrivateKey
  );

  vapidConfigured = true;
}

export const getVapidPublicKey = () => {
  return vapidConfigured ? env.vapidPublicKey : '';
};

export const sendWicketPushNotifications = async (ball) => {
  if (!vapidConfigured) {
    console.warn('[push] VAPID is not configured. Skipping notification.');
    return;
  }

  const subscriptions = await PushSubscription.find({
    matchId: ball.matchId,
  }).lean();

  if (!subscriptions.length) return;

  const payload = JSON.stringify({
    title: 'WICKET! 🏏',
    body: `${ball.batter || 'Batter'} dismissed!`,
    matchId: ball.matchId,
  });

  const results = await Promise.allSettled(
    subscriptions.map(async (saved) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: saved.endpoint,
            keys: saved.keys,
          },
          payload
        );
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: saved._id });
        } else {
          console.error('[push] Notification failed:', error.message);
        }
      }
    })
  );

  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length) {
    console.error(`[push] ${failed.length} notification task(s) failed.`);
  }
};