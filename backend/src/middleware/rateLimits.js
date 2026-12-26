import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const MINUTE = 60_000;
const limit = (options) => rateLimit({
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'too_many_requests' }),
  ...options,
});

// Counters live in memory. That is fine: the backend runs as one replica.
export const createRateLimits = () => ({
  // A whole classroom often shares one IP address, so one person's mistakes must not
  // lock out the others. Only failed tries count: 10 for one name, 100 for the network.
  login: [
    limit({ windowMs: 15 * MINUTE, limit: 100, skipSuccessfulRequests: true }),
    limit({
      windowMs: 15 * MINUTE,
      limit: 10,
      skipSuccessfulRequests: true,
      keyGenerator: (req) => `${ipKeyGenerator(req.ip)} ${req.userId ?? String(req.body?.login).trim().toLowerCase().slice(0, 254)}`,
    }),
  ],
  register: limit({ windowMs: 60 * MINUTE, limit: 100 }),
  join: limit({ windowMs: MINUTE, limit: 600 }),
});
