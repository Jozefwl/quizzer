import http from 'node:http';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { connectDb } from '../src/db.js';
import { createTokens } from '../src/lib/tokens.js';
import { attachRealtime } from '../src/realtime.js';
import { createGameEngine } from '../src/services/gameEngine.js';
import { Quiz } from '../src/models/Quiz.js';
import { createFakeClock } from './fakeClock.js';

export const JWT_SECRET = 'test-secret-test-secret-test-secret-1234';

/** Start the real app on a random port with its own empty database. */
export async function startTestApp({ env = {}, clock = createFakeClock() } = {}) {
  const uri = new URL(process.env.TEST_MONGO_URI);
  uri.pathname = `/test-${randomUUID()}`;
  const config = loadConfig({ MONGODB_URI: uri.href, JWT_SECRET, PUBLIC_URL: 'https://quizzer.test', ...env });
  await connectDb(config.mongoUri);

  const engine = createGameEngine({ clock });
  const app = createApp({ config, engine });
  const server = http.createServer(app);
  const realtime = attachRealtime(server, { tokens: createTokens(config.jwtSecret), engine, clock });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  return {
    url,
    config,
    engine,
    clock,
    request: (method, path, options) => request(url, method, path, options),
    async clear() {
      await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
    },
    async close() {
      engine.stop();
      await realtime.close();
      server.closeAllConnections();
      if (server.listening) await new Promise((resolve) => server.close(resolve));
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    },
  };
}

/** Small fetch wrapper that reads JSON and exposes cookies. */
export async function request(url, method, path, { body, token, cookie, headers = {} } = {}) {
  const response = await fetch(url + path, {
    method,
    redirect: 'manual',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const isJson = response.headers.get('content-type')?.includes('json');
  return {
    status: response.status,
    headers: response.headers,
    text,
    body: isJson && text ? JSON.parse(text) : undefined,
    setCookie: response.headers.get('set-cookie'),
  };
}

export const PASSWORD = 'correct horse battery';
let counter = 0;

/** Register a fresh user. A random client IP keeps the rate limits out of unrelated tests. */
export async function registerUser(app, { username = `user${++counter}`, password = PASSWORD } = {}) {
  const res = await app.request('POST', '/api/auth/register', {
    body: { username, email: `${username}@example.test`, password },
    headers: { 'X-Forwarded-For': randomIp() },
  });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${res.text}`);
  return { username, token: res.body.accessToken, cookie: cookieOf(res), user: res.body.user };
}

export const randomIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`;
export const cookieOf = (res) => res.setCookie?.split(';')[0];

export const SAMPLE = {
  title: 'Sample',
  questions: [
    { type: 'single', title: 'First?', options: ['A', 'B', 'C'], answerSeconds: 20, resultSeconds: 8 },
    { type: 'multiple', title: 'Second?', options: ['X', 'Y', 'Z'], answerSeconds: 10, resultSeconds: 5 },
  ],
};

/** Import a quiz over the API and return its database document. */
export async function createQuiz(app, user, content = SAMPLE) {
  const res = await app.request('POST', '/api/quizzes/import', { token: user.token, body: content });
  return Quiz.findOne({ uid: res.body.quiz.uid });
}

export async function joinGame(app, joinCode, name) {
  const res = await app.request('POST', `/api/join/${joinCode}`, { body: { name } });
  if (res.status !== 201) throw new Error(`join failed: ${res.status} ${res.text}`);
  return res.body;
}
