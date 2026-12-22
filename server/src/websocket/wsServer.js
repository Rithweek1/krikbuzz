import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { buildScoreboard } from '../utils/scoring.js';
import { subscribeEvents } from '../services/pubsub.js';

let wss = null;
let unsubscribe = null;
let heartbeat = null;
const rooms = new Map();

const getRoom = (matchId) => {
  if (!rooms.has(matchId)) rooms.set(matchId, new Set());
  return rooms.get(matchId);
};

const safeSend = (ws, payload) => {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(payload);
  }
};

const sendBall = (client, ball, preSerialized = null) => {
  if (client.ws.readyState !== WebSocket.OPEN) return;
  if (client.replaying) {
    if (client.sentSeqs.has(ball.seq)) return;
    client.sentSeqs.add(ball.seq);
  } else if (ball.seq <= client.lastSentSeq) {
    return;
  }
  if (ball.seq > client.lastSentSeq) client.lastSentSeq = ball.seq;
  safeSend(client.ws, preSerialized || JSON.stringify({ type: 'ball', seq: ball.seq, data: ball }));
};

const broadcastRaw = (matchId, payload) => {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;
  for (const client of room) safeSend(client.ws, payload);
};

export const broadcastBall = (matchId, ball, scoreboard = null) => {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;

  const livePayload = JSON.stringify({
    type: 'ball',
    seq: ball.seq,
    data: ball,
    ...(scoreboard ? { scoreboard } : {}),
  });

  for (const client of room) {
    if (client.replaying) {
      client.buffer.push({ ball, scoreboard });
    } else {
      sendBall(client, ball, livePayload);
    }
  }
};

export const broadcastChat = (matchId, message) => {
  broadcastRaw(matchId, JSON.stringify({ type: 'chat', data: message }));
};

const handleEvent = (event) => {
  if (!event?.matchId) return;
  if (event.type === 'ball') {
    broadcastBall(event.matchId, event.ball, event.scoreboard);
  } else if (event.type === 'chat') {
    broadcastChat(event.matchId, event.message);
  } else if (event.type === 'commentary') {
    broadcastRaw(
      event.matchId,
      JSON.stringify({ type: 'commentary', seq: event.seq, commentary: event.commentary, commentarySource: event.commentarySource })
    );
  } else if (event.type === 'leaderboard') {
    broadcastRaw(event.matchId, JSON.stringify({ type: 'leaderboard', data: event.leaderboard }));
  } else if (event.type === 'innings_summary') {
    broadcastRaw(event.matchId, JSON.stringify({ type: 'innings_summary', data: event.summary }));
  }
};

const handleConnection = async (ws, req) => {
  const url = new URL(req.url || '/ws', 'http://localhost');
  const matchId = (url.searchParams.get('matchId') || 'demo').trim();
  const rawSince = url.searchParams.get('since');
  const since = rawSince !== null && /^\d+$/.test(rawSince) ? Number(rawSince) : 0;

  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  const client = {
    ws,
    matchId,
    replaying: true,
    buffer: [],
    sentSeqs: new Set(),
    lastSentSeq: since,
  };

  const room = getRoom(matchId);
  room.add(client);

  const cleanup = () => {
    room.delete(client);
    if (room.size === 0) rooms.delete(matchId);
  };
  ws.on('close', cleanup);
  ws.on('error', cleanup);

  try {
    const [missed, matchDoc] = await Promise.all([
      Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean(),
      Match.findOne({ matchId }).lean(),
    ]);

    for (const ball of missed) sendBall(client, ball);

    client.buffer.sort((a, b) => a.ball.seq - b.ball.seq);
    for (const item of client.buffer) sendBall(client, item.ball);

    client.buffer = [];
    client.sentSeqs = null;
    client.replaying = false;

    if (matchDoc) {
      safeSend(ws, JSON.stringify({ type: 'snapshot', scoreboard: buildScoreboard(matchDoc) }));
    }
  } catch (err) {
    console.error('[ws] Replay failed:', err.message);
    safeSend(ws, JSON.stringify({ type: 'error', message: 'Failed to replay balls' }));
    client.buffer = [];
    client.sentSeqs = null;
    client.replaying = false;
  }
};

export const attachWebSocketServer = (httpServer) => {
  if (wss) return wss;
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wss.on('connection', handleConnection);
  unsubscribe = subscribeEvents(handleEvent);

  heartbeat = setInterval(() => {
    if (!wss) return;
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30_000);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  return wss;
};

export const closeWebSocketServer = () => {
  if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
  if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  if (wss) {
    for (const client of wss.clients) client.close();
    wss.close();
    wss = null;
  }
  rooms.clear();
};
