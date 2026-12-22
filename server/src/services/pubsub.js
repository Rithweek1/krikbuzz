import { EventEmitter } from 'node:events';
import { env } from '../config/env.js';

const CHANNEL = 'krikbuzz:events';
const emitter = new EventEmitter();
emitter.setMaxListeners(50);

let pubClient = null;
let subClient = null;
let usingRedis = false;

export const initPubSub = async () => {
  if (!env.redisUrl || usingRedis) return usingRedis;
  try {
    const { createClient } = await import('redis');
    pubClient = createClient({ url: env.redisUrl });
    subClient = pubClient.duplicate();
    pubClient.on('error', (err) => console.error('[redis:pub]', err.message));
    subClient.on('error', (err) => console.error('[redis:sub]', err.message));
    await Promise.all([pubClient.connect(), subClient.connect()]);
    await subClient.subscribe(CHANNEL, (raw) => {
      try {
        emitter.emit('event', JSON.parse(raw));
      } catch (err) {
        console.error('[redis:sub] Invalid payload:', err.message);
      }
    });
    usingRedis = true;
    console.log('[pubsub] Redis pub/sub connected (multi-instance enabled)');
  } catch (err) {
    console.warn(`[pubsub] Redis unavailable (${err.message}); falling back to in-process events.`);
    usingRedis = false;
  }
  return usingRedis;
};

export const closePubSub = async () => {
  if (subClient) {
    await subClient.quit().catch(() => {});
    subClient = null;
  }
  if (pubClient) {
    await pubClient.quit().catch(() => {});
    pubClient = null;
  }
  usingRedis = false;
};

export const subscribeEvents = (fn) => {
  emitter.on('event', fn);
  return () => emitter.off('event', fn);
};

export const publishEvent = (event) => {
  if (usingRedis && pubClient?.isOpen) {
    pubClient.publish(CHANNEL, JSON.stringify(event)).catch((err) => {
      console.error('[redis:pub] Publish failed:', err.message);
      emitter.emit('event', event);
    });
    return;
  }
  emitter.emit('event', event);
};

export const acquireDistributedLock = async (key, ttlMs = 2500) => {
  if (!usingRedis || !pubClient?.isOpen) return true;
  try {
    const res = await pubClient.set(key, String(process.pid), { NX: true, PX: ttlMs });
    return res === 'OK';
  } catch {
    return true;
  }
};

export const checkDistributedRateLimit = async (key, max, windowMs) => {
  if (!usingRedis || !pubClient?.isOpen) return null;
  try {
    const now = Date.now();
    const min = now - windowMs;
    const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;
    const multi = pubClient.multi();
    multi.zRemRangeByScore(key, 0, min);
    multi.zCard(key);
    multi.zAdd(key, { score: now, value: member });
    multi.pExpire(key, windowMs);
    const results = await multi.exec();
    const currentCount = Number(results?.[1] ?? 0);
    if (currentCount >= max) {
      await pubClient.zRem(key, member).catch(() => {});
      return false;
    }
    return true;
  } catch {
    return null;
  }
};
