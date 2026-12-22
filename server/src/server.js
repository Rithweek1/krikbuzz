import http from 'node:http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startDemoSimulator, stopDemoSimulator } from './services/demoSimulator.js';
import { attachWebSocketServer, closeWebSocketServer } from './websocket/wsServer.js';
import app from './app.js';

const server = http.createServer(app);

const startServer = async () => {
  try {
    await connectDB();
  } catch (err) {
    console.error('[db] Failed to connect to MongoDB:', err.message);
    if (env.isProduction) {
      process.exit(1);
    }
    console.warn('[db] Continuing without database connection in non-production mode.');
  }

  attachWebSocketServer(server);
  server.listen(env.port, () => {
    console.log(`[server] Krikbuzz Live API listening on http://localhost:${env.port}`);
  });

  try {
    await startDemoSimulator();
  } catch (err) {
    console.error('[demo] Failed to start demo simulator:', err.message);
  }
};

const shutdown = (signal) => {
  console.log(`[server] Received ${signal}. Shutting down gracefully...`);
  stopDemoSimulator();
  closeWebSocketServer();
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
