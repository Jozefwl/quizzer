import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

const good = { MONGODB_URI: 'mongodb://localhost/x', JWT_SECRET: 'a'.repeat(32) };

test('refuses to start without a MongoDB connection string', () => {
  assert.throws(() => loadConfig({ ...good, MONGODB_URI: '' }), /MONGODB_URI/);
});

test('refuses a JWT secret shorter than 32 characters', () => {
  assert.throws(() => loadConfig({ ...good, JWT_SECRET: 'a'.repeat(31) }), /JWT_SECRET/);
});

test('has safe defaults', () => {
  const config = loadConfig(good);
  assert.equal(config.port, 5000);
  assert.equal(config.registrationOpen, true);
  assert.equal(config.secureCookies, true);
  assert.equal(config.publicUrl, 'https://quizzer.waldhauser.sk');
});

test('registration can be closed and the public URL loses its trailing slash', () => {
  const config = loadConfig({ ...good, REGISTRATION_OPEN: 'false', PUBLIC_URL: 'http://localhost:5173/' });
  assert.equal(config.registrationOpen, false);
  assert.equal(config.publicUrl, 'http://localhost:5173');
});
