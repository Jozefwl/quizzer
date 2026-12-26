import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api, ApiError } from './api.js';
import * as session from './session.js';
import { fakeServer, fakeSession, fakeToken } from '../test/server.js';

beforeEach(() => session.clear());
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test('five requests with an old token share one refresh and all succeed', async () => {
  const fresh = fakeSession('fresh');
  const server = fakeServer({
    'GET /api/quizzes': ({ token }) => (token === fresh.accessToken ? [200, { ok: true }] : [401, { error: 'unauthorized' }]),
    'POST /api/auth/refresh': () => [200, fresh],
  });
  session.start(fakeSession('old'));
  const results = await Promise.all([1, 2, 3, 4, 5].map(() => api('/api/quizzes')));
  expect(results).toEqual(Array(5).fill({ ok: true }));
  expect(server.count('POST', '/api/auth/refresh')).toBe(1);
});

test('when the refresh is refused the person is signed out', async () => {
  fakeServer({ 'GET /api/quizzes': () => [401, { error: 'unauthorized' }], 'POST /api/auth/refresh': () => [401, { error: 'unauthorized' }] });
  session.start(fakeSession());
  await expect(api('/api/quizzes')).rejects.toMatchObject({ status: 401 });
  expect(session.getUser()).toBeNull();
});

test('a lost connection does not sign anybody out', async () => {
  fakeServer({ 'GET /api/quizzes': () => [401, { error: 'unauthorized' }], 'POST /api/auth/refresh': () => { throw new TypeError('offline'); } });
  session.start(fakeSession());
  await expect(api('/api/quizzes')).rejects.toMatchObject({ code: 'network' });
  expect(session.getUser()).not.toBeNull();
});

test('the token is renewed before it runs out', async () => {
  vi.useFakeTimers();
  const server = fakeServer({ 'POST /api/auth/refresh': () => [200, fakeSession('next')] });
  const first = fakeSession('first');
  session.start(first);
  expect(await session.getFreshToken()).toBe(first.accessToken);
  vi.advanceTimersByTime(29.5 * 60 * 1000);
  expect(await session.getFreshToken()).not.toBe(first.accessToken);
  expect(server.count('POST', '/api/auth/refresh')).toBe(1);
});

test('a wrong device clock does not matter', async () => {
  const server = fakeServer({});
  // Issued "in the past" according to this device, but received just now.
  const iat = Math.floor(Date.now() / 1000) - 7200;
  const accessToken = `h.${btoa(JSON.stringify({ iat, exp: iat + 1800 }))}.s`;
  session.start({ ...fakeSession(), accessToken });
  expect(await session.getFreshToken()).toBe(accessToken);
  expect(server.calls).toEqual([]);
});

test('errors carry status, code and details', async () => {
  fakeServer({ 'POST /api/x': () => [400, { error: 'invalid_quiz', details: { problems: [] } }] });
  const error = await api('/api/x', { method: 'POST', body: {} }).catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 400, code: 'invalid_quiz', details: { problems: [] } });
});

test('a visitor who never signed in causes no requests', async () => {
  const server = fakeServer({ 'POST /api/auth/refresh': () => [200, fakeSession()] });
  await session.restore();
  expect(server.calls).toEqual([]);
  session.start({ accessToken: fakeToken(), user: { username: 'jozef' } });
  // A page reload starts the module again with empty memory.
  vi.resetModules();
  const reloaded = await import('./session.js');
  expect(reloaded.getUser()).toBeNull();
  await reloaded.restore();
  expect(reloaded.getUser().username).toBe('jozef');
});
