import { rateLimit } from 'express-rate-limit';

const MINUTE = 60_000;
const limit = (options) => rateLimit({
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'too_many_requests' }),
  ...options,
});

// Counters live in memory. That is fine: the backend runs as one replica.
export const createRateLimits = () => ({
  // Only failed logins count.
  login: limit({ windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true }),
  register: limit({ windowMs: 60 * MINUTE, limit: 20 }),
  // A whole classroom often shares one IP address, so joining a game is generous.
  join: limit({ windowMs: MINUTE, limit: 600 }),
});
