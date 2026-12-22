import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { getDBStatus } from './config/db.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import matchRoutes from './routes/matchRoutes.js';

const app = express();

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (curl, health checks, server-to-server)
    if (!origin || env.clientOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new AppError(`CORS blocked for origin: ${origin}`, 403));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'krikbuzz-live-server',
    database: getDBStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/matches', matchRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
