import { z } from 'zod';

export const registerSchema = z.object({
  // No @ allowed, otherwise a username could look like somebody else's e-mail.
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(10).max(200),
});

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(200),
});
