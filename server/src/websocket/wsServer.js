import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { onDemoBall } from '../services/demoSimulator.js';

let wss = null;
let unsubscribe = null;
const rooms = new Map(); // matchId -> Set<ClientState>

const getRoom = (matchId) => {
  if (!rooms.has(matchId)) rooms.set(matchId, new Set());
  return rooms.get(matchId);
};

const sendBall = (client, ball) => {
  if (client.ws.readyState !== WebSocket.OPEN) return;
  if (client.sentSeqs.has(ball.seq)) return;
  client.sentSeqs.add(ball.seq);
  client.ws.send(JSON.stringify({ type: 'ball', seq: ball.seq, data: ball }));
};

export const broadcastBall = (matchId, ball) => {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;

  for (const client of room) {
    if (client.replaying) {
      client.buffer.push(ball);
    } else {
      sendBall(client, ball);
    }
  }
};

export const broadcastChat = (matchId, message) => {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;

  const payload = JSON.stringify({ type: 'chat', data: message });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
};

const handleConnection = async (ws, req) => {
  const url = new URL(req.url || '/ws', 'http://localhost');
  const matchId = (url.searchParams.get('matchId') || 'demo').trim();
  const rawSince = url.searchParams.get('since');
  const since = rawSince !== null && /^\d+$/.test(rawSince) ? Number(rawSince) : 0;

  const client = {
    ws,
    matchId,
    replaying: true,
    buffer: [],
    sentSeqs: new Set(),
  };

  // 1. Register client immediately so live events are buffered during replay
  const room = getRoom(matchId);
  room.add(client);

  const cleanup = () => {
    room.delete(client);
    if (room.size === 0) rooms.delete(matchId);
  };
  ws.on('close', cleanup);
  ws.on('error', cleanup);

  // 2. Replay missed persisted balls in ascending seq order
  try {
    const missed = await Ball.find({ matchId, seq: { $gt: since } })
      .sort({ seq: 1 })
      .lean();

    for (const ball of missed) {
      sendBall(client, ball);
    }

    // 3. Flush buffered live balls in ascending order, deduplicated
    client.buffer.sort((a, b) => a.seq - b.seq);
    for (const ball of client.buffer) {
      sendBall(client, ball);
    }
    client.buffer = [];
    client.replaying = false;
  } catch (err) {
    console.error('[ws] Replay failed:', err.message);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'error', message: 'Failed to replay balls' }));
    }
    client.buffer = [];
    client.replaying = false;
  }
};

export const attachWebSocketServer = (httpServer) => {
  if (wss) return wss;
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wss.on('connection', handleConnection);
  unsubscribe = onDemoBall(({ ball }) => {
    broadcastBall(ball.matchId, ball);
  });
  return wss;
};

export const closeWebSocketServer = () => {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  if (wss) {
    for (const client of wss.clients) client.close();
    wss.close();
    wss = null;
  }
  rooms.clear();
};
