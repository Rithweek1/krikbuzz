import WebSocket from 'ws';

const BASE = (process.env.BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');
const WS_BASE = (process.env.WS_URL || BASE.replace(/^http/, 'ws')).replace(/\/+$/, '');

const log = (name, ok, detail = '') =>
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ' — ' + detail : ''}`);

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  let body = null;
  try { body = await res.json(); } catch {}
  return { status: res.status, body };
}

async function signupUser(tag) {
  const email = `audit_${tag}_${Date.now()}@example.com`;
  const password = 'TestPassword123!';
  const r = await req('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, name: `Audit ${tag}`, role: 'admin' }),
  });
  return { ...r, email, password };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const health = await req('/api/health');
log('GET /api/health', health.status === 200 && health.body?.status === 'ok', `${health.status} ${JSON.stringify(health.body)}`);

const u1 = await signupUser('fan1');
log('POST /api/auth/signup (forces fan role)', u1.status === 201 && u1.body?.user?.role === 'fan' && !!u1.body?.token, `status=${u1.status}, role=${u1.body?.user?.role}`);

const login = await req('/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({ email: u1.email, password: u1.password }),
});
log('POST /api/auth/login', login.status === 200 && !!login.body?.token, `status=${login.status}`);
const auth = { Authorization: `Bearer ${login.body?.token || u1.body?.token}` };

const sim = await req('/api/matches/demo/simulate', { method: 'POST', headers: auth });
log('POST /api/matches/demo/simulate blocks fan (403)', sim.status === 403, `status=${sim.status}`);

const matches = await req('/api/matches');
const demoMatch = (matches.body?.matches || []).find((m) => m.matchId === 'demo');
log('GET /api/matches (has demo)', matches.status === 200 && !!demoMatch, `status=${matches.status}`);

const balls0 = await req('/api/matches/demo/balls?since=0');
const ballArr = balls0.body?.balls || [];
const lastSeq = ballArr.length ? ballArr[ballArr.length - 1].seq : 0;
log('GET /api/matches/demo/balls?since=0', balls0.status === 200 && Array.isArray(balls0.body?.balls), `count=${ballArr.length}, lastSeq=${lastSeq}`);

if (ballArr.length > 0) {
  const pivot = Math.max(0, lastSeq - 2);
  const after = await req(`/api/matches/demo/balls?since=${pivot}`);
  const ok = (after.body?.balls || []).every((b) => b.seq > pivot);
  log('GET /balls?since=<seq> strictly after seq', ok, `returned=${after.body?.balls?.length}`);
}

const curInnings = demoMatch?.innings ?? 1;
const curOver = Math.floor((demoMatch?.legalBalls ?? 0) / 6);
const futureOver = curOver + 2 < 20 ? curOver + 2 : 0;
const futureInn = curOver + 2 < 20 ? curInnings : curInnings === 1 ? 2 : 1;

if (futureInn === curInnings && futureOver > curOver || futureInn > curInnings) {
  const p1 = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ innings: futureInn, over: futureOver, bucket: '6-10' }),
  });
  log('POST /predictions (valid future over)', p1.status === 201, `status=${p1.status}`);

  const pDup = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ innings: futureInn, over: futureOver, bucket: '0-5' }),
  });
  log('POST /predictions (duplicate rejected)', pDup.status === 409, `status=${pDup.status}`);
}

const lb = await req('/api/matches/demo/leaderboard');
log('GET /api/matches/demo/leaderboard', lb.status === 200 && Array.isArray(lb.body?.leaderboard), `status=${lb.status}`);

const u2 = await signupUser('mod');
const modAuth = { Authorization: `Bearer ${u2.body?.token}` };
const abuse = await req('/api/matches/demo/chat', {
  method: 'POST',
  headers: modAuth,
  body: JSON.stringify({ text: 'You are a total idiot, go kill yourself' }),
});
log('POST /chat moderation returns 422', abuse.status === 422, `status=${abuse.status}`);

const statuses = [];
for (let i = 1; i <= 6; i++) {
  const c = await req('/api/matches/demo/chat', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ text: `Great shot #${i}` }),
  });
  statuses.push(c.status);
}
log('POST /chat rate limit (5 / 10s)', statuses.slice(0, 5).every((s) => s === 201) && statuses[5] === 429, `statuses=${statuses.join(',')}`);

const askGood = await req('/api/matches/demo/ask', {
  method: 'POST',
  body: JSON.stringify({ question: 'Who is the top scorer?' }),
});
log('POST /ask (top scorer)', askGood.status === 200 && typeof askGood.body?.answer === 'string', `source=${askGood.body?.source}, answer="${askGood.body?.answer}"`);

const askRefuse = await req('/api/matches/demo/ask', {
  method: 'POST',
  body: JSON.stringify({ question: 'What is the humidity in Mumbai and who won the 1983 World Cup?' }),
});
log('POST /ask (refusal check)', askRefuse.status === 200 && askRefuse.body?.available === false, `available=${askRefuse.body?.available}, answer="${askRefuse.body?.answer}"`);

const N = 50;
const arrivals = new Map();
const sockets = [];
let openCount = 0;

await new Promise((resolve) => {
  const timer = setTimeout(resolve, 12000);
  for (let i = 0; i < N; i++) {
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${lastSeq}`);
    sockets.push(ws);
    ws.on('open', () => { openCount++; });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.type === 'ball' && Number.isInteger(msg.seq) && msg.seq > lastSeq) {
        if (!arrivals.has(msg.seq)) arrivals.set(msg.seq, []);
        arrivals.get(msg.seq).push(Date.now());
        if (arrivals.get(msg.seq).length === N) {
          clearTimeout(timer);
          resolve();
        }
      }
    });
    ws.on('error', () => {});
  }
});

let maxSpread = -1;
let completeSeq = null;
for (const [seq, times] of arrivals.entries()) {
  if (times.length === N) {
    maxSpread = Math.max(...times) - Math.min(...times);
    completeSeq = seq;
    break;
  }
}
sockets.forEach((ws) => ws.close());
log('WS 50-client fan-out <= 1000ms', openCount === N && completeSeq !== null && maxSpread <= 1000, `open=${openCount}/${N}, seq=${completeSeq}, spread=${maxSpread}ms`);

await wait(8000);
const replaySeqs = [];
await new Promise((resolve) => {
  const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${lastSeq}`);
  const timer = setTimeout(() => { ws.close(); resolve(); }, 5000);
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === 'ball' && Number.isInteger(msg.seq)) replaySeqs.push(msg.seq);
    if (replaySeqs.length >= 2) { clearTimeout(timer); ws.close(); resolve(); }
  });
  ws.on('error', () => { clearTimeout(timer); resolve(); });
});
const inOrder = replaySeqs.length >= 2 && replaySeqs.every((s, idx) => idx === 0 ? s === lastSeq + 1 : s === replaySeqs[idx - 1] + 1);
log('WS reconnect replay (no gap, strict order)', inOrder, `from since=${lastSeq} got [${replaySeqs.join(', ')}]`);
