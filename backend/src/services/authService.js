import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HttpError, isDuplicate } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { User } from '../models/User.js';

export const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
// Two open tabs may send the same refresh token at the same moment. That is not theft.
const REUSE_GRACE_MS = 10_000;

// Only a hash is stored, so a leaked database does not hand out working sessions.
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const unauthorized = () => new HttpError(401, 'unauthorized');

export const publicUser = (user) => ({ uid: user.uid, username: user.username, email: user.email });

export async function registerUser({ username, email, password }) {
  try {
    return await User.create({ username, email, passwordHash: await hashPassword(password) });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    throw new HttpError(409, error.keyPattern?.email ? 'email_taken' : 'username_taken');
  }
}

// Checked when the user does not exist, so both cases take the same time.
const dummyHash = hashPassword(randomUUID());

export async function checkLogin({ login, password }) {
  const user = await User.findOne(login.includes('@') ? { email: login } : { username: login });
  const matches = await verifyPassword(password, user?.passwordHash ?? await dummyHash);
  if (!user || !matches) throw new HttpError(401, 'wrong_login');
  return user;
}

/** Create a refresh token. familyId links it with the token it replaces. */
export async function issueRefreshToken(userId, familyId = randomUUID()) {
  const token = randomBytes(32).toString('base64url');
  await RefreshToken.create({ userId, familyId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + REFRESH_MS) });
  return token;
}

/** Swap a refresh token for a new one. Returns the user and the new token. */
export async function rotateRefreshToken(token) {
  if (!token) throw unauthorized();
  const now = new Date();
  const tokenHash = sha256(token);

  // Marking as used and reading is one step, so only one request can be first.
  const stored = await RefreshToken.findOneAndUpdate({ tokenHash, usedAt: null }, { usedAt: now }) ??
    await RefreshToken.findOne({ tokenHash });
  if (!stored || stored.expiresAt <= now) throw unauthorized();

  if (stored.usedAt && now - stored.usedAt > REUSE_GRACE_MS) {
    // Somebody kept an old token. We cannot tell who is the thief, so everyone signs in again.
    await RefreshToken.deleteMany({ familyId: stored.familyId });
    throw unauthorized();
  }

  const user = await User.findById(stored.userId);
  if (!user) throw unauthorized();
  return { user, refreshToken: await issueRefreshToken(user._id, stored.familyId) };
}

export async function revokeRefreshToken(token) {
  if (!token) return;
  const stored = await RefreshToken.findOne({ tokenHash: sha256(token) });
  if (stored) await RefreshToken.deleteMany({ familyId: stored.familyId });
}
