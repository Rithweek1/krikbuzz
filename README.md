# Krikbuzz Live

Full-stack real-time cricket match platform built with React, Vite, Tailwind CSS, Node.js, Express, MongoDB Atlas (Mongoose), JWT + bcrypt, native WebSockets (`ws`), and the Gemini API.

## Project Structure

```text
krikbuzz-live/
├── client/                  # React + Vite + Tailwind CSS + React Router
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── api/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── pages/
│       └── utils/
├── server/                  # Node.js + Express + Mongoose + ws + Gemini
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/          # Environment & MongoDB connection
│       ├── controllers/
│       ├── middleware/      # Centralized error handling & auth
│       ├── models/
│       ├── routes/
│       ├── services/
│       ├── utils/
│       ├── websocket/
│       ├── app.js
│       └── server.js
├── .gitignore
├── package.json             # Optional root helper scripts
└── README.md
```

Both `client/` and `server/` are independently runnable with their own `package.json` and `.env` files.

## Installation

Install dependencies for both apps from the repo root:

```bash
npm run install:all
```

Or independently:

```bash
cd server && npm install
cd client && npm install
```

## Environment Variables

Copy the example files (already created locally with placeholders — never commit `.env`):

### `server/.env`
- `PORT` — API port (default: `5000`)
- `NODE_ENV` — `development` or `production`
- `CLIENT_URL` — Allowed frontend origin(s), comma-separated (default: `http://localhost:5173`)
- `MONGODB_URI` — MongoDB Atlas connection string (`mongodb+srv://...`)
- `JWT_SECRET` — Strong random secret for signing JWT tokens
- `JWT_EXPIRES_IN` — Token expiry (default: `7d`)
- `GEMINI_API_KEY` — Google Gemini API key
- `GEMINI_MODEL` — Gemini model name (default: `gemini-2.5-flash`)

### `client/.env`
- `VITE_API_URL` — Backend REST API base URL (default: `http://localhost:5000/api`)
- `VITE_WS_URL` — Backend WebSocket URL (default: `ws://localhost:5000`)

## Running in Development

Run backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm run dev:server
# or: cd server && npm run dev

# Terminal 2 — Frontend App (http://localhost:5173)
npm run dev:client
# or: cd client && npm run dev
```

Health check endpoint: `GET http://localhost:5000/api/health`

## Building & Running in Production

```bash
# Build frontend
npm run build

# Start backend
npm run start:server

# Preview built frontend (for local verification)
npm run start:client
```

## Demo Match

The platform is structured around an always-live demo match with ID `demo` (`/` and `/matches/demo`).

## Deployment (MongoDB Atlas, Render, Vercel)

1. **MongoDB Atlas**
   - Create a cluster, add a DB user, allow network access (`0.0.0.0/0` for Render or specific IPs).
   - Copy the SRV URI into `MONGODB_URI`.
   - Seed one admin account locally: `npm --prefix server run seed:admin`.

2. **Render (Backend)**
   - Create a Web Service pointing to `server/` (Root Directory: `server`).
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Environment Variables: `NODE_ENV=production`, `PORT=5000`, `CLIENT_URL=https://<your-vercel-app>.vercel.app`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, optional `GEMINI_API_KEY`, `GEMINI_MODEL`.

3. **Vercel (Frontend)**
   - Import the repo with Root Directory `client` (Framework: Vite, Build: `npm run build`, Output: `dist`).
   - Environment Variables:
     - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
     - `VITE_WS_URL=wss://<your-render-service>.onrender.com`

