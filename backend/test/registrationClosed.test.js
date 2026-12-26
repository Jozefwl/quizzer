import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, PASSWORD } from './helpers.js';

test('registration can be switched off', async () => {
  const app = await startTestApp({ env: { REGISTRATION_OPEN: 'false' } });
  const res = await app.request('POST', '/api/auth/register', { body: { username: 'late', email: 'late@example.test', password: PASSWORD } });
  await app.close();
  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'registration_closed');
});
