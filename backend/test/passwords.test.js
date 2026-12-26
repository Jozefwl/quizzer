import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/lib/passwords.js';

test('a hash hides the password and only the right password matches', async () => {
  const hash = await hashPassword('tajné heslo 123');
  assert.match(hash, /^scrypt\$32768\$8\$3\$/);
  assert.ok(!hash.includes('tajné'));
  assert.equal(await verifyPassword('tajné heslo 123', hash), true);
  assert.equal(await verifyPassword('tajné heslo 124', hash), false);
});

test('the same password hashes differently each time', async () => {
  assert.notEqual(await hashPassword('same password'), await hashPassword('same password'));
});

test('a damaged hash never matches', async () => {
  assert.equal(await verifyPassword('x', 'nonsense'), false);
  assert.equal(await verifyPassword('x', ''), false);
});
