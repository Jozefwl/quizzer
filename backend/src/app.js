import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { isDbReady } from './db.js';
import { errorHandler, notFound } from './lib/errors.js';
import { createTokens } from './lib/tokens.js';
import { createRateLimits } from './middleware/rateLimits.js';
import { requireUser } from './middleware/requireUser.js';
import { authRoutes } from './routes/auth.js';
import { gameRoutes } from './routes/games.js';
import { joinRoutes } from './routes/join.js';
import { quizRoutes } from './routes/quizzes.js';
import { sharedRoutes } from './routes/shared.js';
import { sharePageRoutes } from './routes/sharePage.js';
import './models/Answer.js';
import './models/Game.js';
import './models/Player.js';
import './models/Quiz.js';
import './models/RefreshToken.js';
import './models/User.js';

/** Build the HTTP part of the backend. The live part is in realtime.js. */
export function createApp({ config, engine }) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());

  // Kubernetes asks these two: "are you alive?" and "can you take traffic?".
  app.get('/healthz', (req, res) => res.json({ ok: true }));
  app.get('/readyz', (req, res) => res.status(isDbReady() ? 200 : 503).json({ ok: isDbReady() }));

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const tokens = createTokens(config.jwtSecret);
  const context = { config, tokens, engine, limits: createRateLimits(), requireUser: requireUser(tokens) };
  app.use('/api/auth', authRoutes(context));
  app.use('/api/quizzes', quizRoutes(context));
  app.use('/api/games', gameRoutes(context));
  app.use('/api/join', joinRoutes(context));
  app.use('/api/shared', sharedRoutes(context));
  app.use('/s', sharePageRoutes(context));

  app.use(() => { throw notFound(); });
  app.use(errorHandler);
  return app;
}
