# Krikbuzz Live — Real-Time Cricket Match Centre

Full-stack real-time cricket match centre featuring sub-second WebSocket fan-out, gap-free reconnect replay, over predictions with live leaderboard, rate-limited AI-moderated fan chat, grounded AI ball commentary, AI innings summaries, "Ask the Match" (with voice input), and offline-ready PWA scorecard support.

## Architecture

- **Web Client (`client/`)**: React 19 + Vite + Tailwind CSS v4 (mobile-first), service worker offline shell/scorecard cache, Web Push-free installable PWA icons (`192x192` & `512x512`), Web Speech API voice input for Ask the Match.
- **API & WebSocket Hub (`server/`)**: Express 5 + `ws` + MongoDB (Mongoose) + Gemini (`@google/genai`).
- **Demo Match Simulator**: Always-live `demo` match generating at least one delivery every 3 seconds, looping forever while incrementing `seq` monotonically and bumping `cycle` per new match so prediction history stays clean.
- **Horizontal Scaling (G1)**: Optional Redis pub/sub (`REDIS_URL`) coordinates WebSocket fan-out, chat rate limiting (`5 messages / 10s`), and single-leader simulator locking across multiple backend instances.

## Quick Start

1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Configure environment files (do **not** commit `.env` files):
   - Copy `server/.env.example` to `server/.env` and fill in `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and admin credentials.
   - Copy `client/.env.example` to `client/.env` and point `VITE_API_URL` / `VITE_WS_URL` at your backend.
   - On Windows networks where MongoDB SRV lookup fails (`querySrv ECONNREFUSED`), set `FORCE_PUBLIC_DNS=true` in `server/.env`.
3. Seed the admin account (once):
   ```bash
   npm --prefix server run seed:admin
   ```
4. Run locally:
   ```bash
   npm run dev:server   # http://localhost:5000 (+ /ws)
   npm run dev:client   # http://localhost:5173
   ```

## Enabling Multi-Instance Redis Pub/Sub (G1)

1. Install Redis client in `server/`:
   ```bash
   npm --prefix server install redis
   ```
2. Set `REDIS_URL=redis://...` on both instances.
3. Run Instance A with `ENABLE_SIMULATOR=true` and Instance B with `ENABLE_SIMULATOR=false`.

## API & WebSocket Contract

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Returns `{ "status": "ok", ... }` |
| `POST /api/auth/signup` | `{ email, password, name }` -> `{ token, user }` (always role `fan`) |
| `POST /api/auth/login` | `{ email, password }` -> `{ token, user }` |
| `GET /api/matches` | Match list with computed overs, run rate, `nextOpenOver` |
| `GET /api/matches/:id/balls?since=<seq>` | All balls strictly after `seq` (optional `&limit=` for initial UI loads) |
| `WS /ws?matchId=<id>&since=<seq>` | Streams `{ "type": "ball", "seq": <int>, "data": {...} }`, replay before live |
| `POST /api/matches/:id/predictions` | Auth required; `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/predictions/me` | Auth required; current fan's prediction history |
| `GET /api/matches/:id/leaderboard` | Live match leaderboard (`10` exact, `3` adjacent, `0` miss) |
| `POST /api/matches/:id/chat` | Auth required; `{ text }`; `5/10s` rate limit (`429`), AI moderation (`422`) |
| `POST /api/matches/:id/ask` | `{ question }` -> `{ answer, available, source }` grounded in stored ball data |
| `POST /api/matches/:id/simulate` | Admin only (`403` for fans) |

## Tests

- **Unit tests** (overs/RR, wides/no-balls, locking, prediction scoring, stats aggregation, fallback commentary, moderation):
  ```bash
  cd server && npm test
  ```
- **Live contract & 50-client WebSocket test**:
  ```bash
  cd server
  BASE_URL="https://your-backend.example.com" WS_URL="wss://your-backend.example.com" npm run test:contract
  ```

## Walkthrough Notes

1. **How a reconnecting fan gets missed balls (no gaps, no duplicates):**
   On `/ws?matchId=demo&since=<seq>`, the server registers the socket into the match room *immediately* with `replaying = true` so incoming live balls buffer in memory while MongoDB queries `seq > since` sorted ascending. Missed balls are flushed first, followed by sorted buffered live balls deduplicated by `seq`. Once caught up, the server drops the replay `Set` for O(1) `lastSentSeq` tracking and sends a `snapshot` scoreboard payload (guarded on the client by `lastSeq >= current.lastSeq`).
2. **How we stop the AI from inventing stats:**
   `matchStatsService.js` aggregates ground-truth totals (runs, wickets, overs, top batter, top bowler, over breakdowns) deterministically from persisted `Ball` documents first. Gemini (`thinkingBudget: 0` on `gemini-2.5-flash`) only phrases commentary from a single delivery JSON (async, never blocking live ball broadcast) or answers Q&A strictly from the computed snapshot JSON with an explicit refusal rule whenever data is unavailable or out of scope (weather, venue, history, predictions).
3. **What breaks first at 100,000 fans:**
   Single-node WebSocket memory/event-loop fan-out and thundering-herd MongoDB replay queries when phones reconnect simultaneously. Scaling out uses Redis pub/sub across WS instances, caching the last ~200 balls in Redis/CDN for replay reads, pre-serializing each broadcast JSON payload once per ball (instead of once per client), generating AI commentary once per ball (never per fan), and moving chat/rate limits behind Redis.

## Deployment Checklist

- Deploy `server/` on a persistent host that supports WebSockets and background timers (Render, Railway, Fly.io, or VPS). Vercel serverless functions cannot host `/ws` or the infinite simulator loop.
- Configure `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLIENT_URL`, and admin credentials on the backend host.
- Deploy `client/` on Vercel with `VITE_API_URL` and `VITE_WS_URL` pointing to your backend host, and confirm Vercel Deployment Protection is disabled for public evaluation links.
