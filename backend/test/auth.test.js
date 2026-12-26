import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startTestApp, registerUser, cookieOf, randomIp, PASSWORD, JWT_SECRET } from './helpers.js';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { createTokens } from '../src/lib/tokens.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());

const login = (body, ip = randomIp()) => app.request('POST', '/api/auth/login', { body, headers: { 'X-Forwarded-For': ip } });
const refresh = (cookie) => app.request('POST', '/api/auth/refresh', { cookie });
const register = (body) => app.request('POST', '/api/auth/register', { body, headers: { 'X-Forwarded-For': randomIp() } });

test('login works by username and by e-mail in any letter case', async () => {
  await registerUser(app, { username: 'Jozef' });
  for (const name of ['jozef', 'JOZEF', 'jozef@example.test', 'Jozef@Example.TEST']) {
    const res = await login({ login: name, password: PASSWORD });
    assert.equal(res.status, 200, name);
    assert.equal(res.body.user.username, 'jozef');
    assert.equal(res.body.user.passwordHash, undefined);
  }
});

test('registration refuses short passwords, bad names and taken names', async () => {
  await registerUser(app, { username: 'taken' });
  const short = await register({ username: 'shorty', email: 's@example.test', password: '123456789' });
  assert.equal(short.status, 400);
  assert.deepEqual(short.body.details.fields, ['password']);
  // An @ in a username could imitate somebody's e-mail address.
  assert.equal((await register({ username: 'a@b.c', email: 'x@example.test', password: PASSWORD })).status, 400);
  const sameName = await register({ username: 'TAKEN', email: 'other@example.test', password: PASSWORD });
  assert.equal(sameName.status, 409);
  assert.equal(sameName.body.error, 'username_taken');
  const sameMail = await register({ username: 'other', email: 'Taken@example.test', password: PASSWORD });
  assert.equal(sameMail.body.error, 'email_taken');
});

test('wrong password and unknown user look the same', async () => {
  await registerUser(app, { username: 'known' });
  const wrong = await login({ login: 'known', password: 'not the password' });
  const unknown = await login({ login: 'nobody', password: 'not the password' });
  assert.equal(wrong.status, 401);
  assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);
});

test('a query object instead of a name is refused', async () => {
  assert.equal((await login({ login: { $gt: '' }, password: PASSWORD })).status, 400);
});

test('the access token lives 30 minutes and the refresh cookie is locked down', async () => {
  const res = await register({ username: 'cookie', email: 'cookie@example.test', password: PASSWORD });
  const { iat, exp } = jwt.decode(res.body.accessToken);
  assert.equal(exp - iat, 1800);
  assert.match(res.setCookie, /HttpOnly/);
  assert.match(res.setCookie, /Secure/);
  assert.match(res.setCookie, /SameSite=Strict/);
  assert.match(res.setCookie, /Path=\/api\/auth/);
  assert.match(res.setCookie, /Max-Age=2592000/);
});

test('me needs a valid user token', async () => {
  const { token, user } = await registerUser(app);
  const ok = await app.request('GET', '/api/auth/me', { token });
  assert.deepEqual(ok.body.user, user);
  assert.equal((await app.request('GET', '/api/auth/me')).status, 401);
  assert.equal((await app.request('GET', '/api/auth/me', { token: 'junk' })).status, 401);
  const player = createTokens(JWT_SECRET).signPlayerToken({ playerId: '1', gameId: '2', name: 'Jana' });
  assert.equal((await app.request('GET', '/api/auth/me', { token: player })).status, 401);
});

test('refresh gives a new access token and a new cookie', async () => {
  const { cookie, user } = await registerUser(app);
  const res = await refresh(cookie);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.user, user);
  assert.notEqual(cookieOf(res), cookie);
  assert.equal((await app.request('GET', '/api/auth/me', { token: res.body.accessToken })).status, 200);
});

test('two tabs may refresh with the same cookie at the same moment', async () => {
  const { cookie } = await registerUser(app);
  const results = await Promise.all([refresh(cookie), refresh(cookie), refresh(cookie)]);
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200]);
});

test('an old refresh token used again later switches off the whole chain', async () => {
  const { cookie } = await registerUser(app);
  const newer = cookieOf(await refresh(cookie));
  await RefreshToken.updateMany({ usedAt: { $ne: null } }, { usedAt: new Date(Date.now() - 11_000) });
  assert.equal((await refresh(cookie)).status, 401);
  assert.equal((await refresh(newer)).status, 401);
});

test('an expired refresh token is refused even before MongoDB removes it', async () => {
  const { cookie } = await registerUser(app);
  await RefreshToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await refresh(cookie)).status, 401);
});

test('logout ends the session', async () => {
  const { cookie } = await registerUser(app);
  const res = await app.request('POST', '/api/auth/logout', { cookie });
  assert.equal(res.status, 204);
  assert.match(res.setCookie, /quizzer_refresh=;/);
  assert.equal((await refresh(cookie)).status, 401);
  assert.equal((await refresh(undefined)).status, 401);
});

test('the 11th failed login in a row is blocked', async () => {
  const ip = randomIp();
  for (let i = 0; i < 10; i++) assert.equal((await login({ login: 'nobody', password: 'wrong wrong' }, ip)).status, 401);
  const blocked = await login({ login: 'nobody', password: 'wrong wrong' }, ip);
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, { error: 'too_many_requests' });
});

test('wrong logins of one person do not lock out others on the same network', async () => {
  const ip = randomIp();
  const teacher = await registerUser(app);
  for (let i = 0; i < 12; i++) await login({ login: 'student', password: 'wrong wrong' }, ip);
  const res = await login({ login: teacher.username, password: PASSWORD }, ip);
  assert.equal(res.status, 200);
});

test('trying many different names from one network is stopped too', async () => {
  const ip = randomIp();
  const statuses = [];
  for (let i = 0; i < 101; i++) statuses.push((await login({ login: `name${i}`, password: 'x' }, ip)).status);
  assert.equal(statuses[99], 401);
  assert.equal(statuses[100], 429);
});
