import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

// scrypt is slow on purpose. These numbers need about 32 MB of memory per login,
// which hurts somebody guessing millions of passwords and nobody else.
const COST = { N: 32768, r: 8, p: 3 };
const KEY_LENGTH = 32;
const derive = (password, salt, { N, r, p }) =>
  scryptAsync(password.normalize('NFKC'), salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r });

/** The result carries its own settings and salt: scrypt$N$r$p$salt$hash */
export async function hashPassword(plain) {
  const salt = randomBytes(16);
  const key = await derive(plain, salt, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(plain, stored) {
  const [kind, N, r, p, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = await derive(plain, Buffer.from(salt, 'base64url'), { N: +N, r: +r, p: +p });
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
