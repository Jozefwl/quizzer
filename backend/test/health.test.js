import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());

test('unknown API address answers with a JSON 404', async () => {
  const res = await app.request('GET', '/api/nope');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'not_found' });
});

test('broken JSON is a 400, not a crash', async () => {
  const res = await fetch(app.url + '/api/nope', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'bad_json' });
});

test('healthz stays up while readyz and the public health follow the database', async () => {
  const health = await app.request('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { ok: true });
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal((await app.request('GET', '/healthz')).status, 200);
  assert.equal((await app.request('GET', '/readyz')).status, 200);
  await mongoose.disconnect();
  assert.equal((await app.request('GET', '/healthz')).status, 200);
  assert.equal((await app.request('GET', '/readyz')).status, 503);
  const down = await app.request('GET', '/api/health');
  assert.equal(down.status, 503);
  assert.deepEqual(down.body, { ok: false });
});
