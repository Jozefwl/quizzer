import { Router } from 'express';
import { HttpError } from '../lib/errors.js';
import { validate } from '../lib/validate.js';
import { loginSchema, registerSchema } from '../schemas/auth.js';
import {
  REFRESH_MS, checkLogin, issueRefreshToken, publicUser, registerUser, revokeRefreshToken, rotateRefreshToken,
} from '../services/authService.js';
import { deleteAccount } from '../services/deleteService.js';

const COOKIE = 'quizzer_refresh';

export function authRoutes({ config, tokens, engine, limits, requireUser }) {
  const router = Router();
  // JavaScript cannot read this cookie and the browser sends it only to /api/auth.
  const cookieOptions = { httpOnly: true, secure: config.secureCookies, sameSite: 'strict', path: '/api/auth' };

  const sendSession = (res, status, user, refreshToken) => {
    res.cookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: REFRESH_MS });
    res.status(status).json({ accessToken: tokens.signUserToken(user), user: publicUser(user) });
  };

  router.post('/register', limits.register, async (req, res) => {
    if (!config.registrationOpen) throw new HttpError(403, 'registration_closed');
    const user = await registerUser(validate(registerSchema, req.body));
    sendSession(res, 201, user, await issueRefreshToken(user._id));
  });

  router.post('/login', limits.login, async (req, res) => {
    const user = await checkLogin(validate(loginSchema, req.body));
    sendSession(res, 200, user, await issueRefreshToken(user._id));
  });

  router.post('/refresh', async (req, res) => {
    const { user, refreshToken } = await rotateRefreshToken(req.cookies[COOKIE]);
    sendSession(res, 200, user, refreshToken);
  });

  router.post('/logout', async (req, res) => {
    await revokeRefreshToken(req.cookies[COOKIE]);
    res.clearCookie(COOKIE, cookieOptions).status(204).end();
  });

  router.get('/me', requireUser, (req, res) => res.json({ user: publicUser(req.user) }));

  router.delete('/me', requireUser, limits.login, async (req, res) => {
    await deleteAccount(req.user, req.body?.password, engine);
    res.clearCookie(COOKIE, cookieOptions).status(204).end();
  });

  return router;
}
