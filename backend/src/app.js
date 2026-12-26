import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { isDbReady } from './db.js';
import { errorHandler, notFound } from './lib/errors.js';
import './models/Answer.js';
import './models/Game.js';
import './models/Player.js';
import './models/Quiz.js';
import './models/RefreshToken.js';
import './models/User.js';

/** Build the HTTP part of the backend. The live part is in realtime.js. */
export function createApp({ config }) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());

  // Kubernetes asks these two: "are you alive?" and "can you take traffic?".
  app.get('/healthz', (req, res) => res.json({ ok: true }));
  app.get('/readyz', (req, res) => res.status(isDbReady() ? 200 : 503).json({ ok: isDbReady() }));

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(() => { throw notFound(); });
  app.use(errorHandler);
  return app;
}
