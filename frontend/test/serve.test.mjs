import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../serve.mjs';

let server, root, base;
before(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'quizzer-serve-'));
  fs.mkdirSync(path.join(root, 'assets'));
  fs.writeFileSync(path.join(root, 'index.html'), '<title>Quizzer</title>');
  fs.writeFileSync(path.join(root, 'assets', 'app-1.js'), 'let a;');
  server = createServer({ root });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(root, { recursive: true });
});

/** fetch() tidies up "..", so this sends the path exactly as written. */
const raw = (target) => new Promise((resolve, reject) => {
  const { port } = server.address();
  http.get({ host: '127.0.0.1', port, path: target }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
});

test('deep links open the app and assets are cached for a year', async () => {
  for (const url of ['/', '/play/ABCD2345', '/shared/a-b_c']) {
    const res = await fetch(base + url);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Quizzer/);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
  }
  assert.match((await fetch(base + '/assets/app-1.js')).headers.get('cache-control'), /immutable/);
  assert.equal((await fetch(base + '/assets/missing.js')).status, 404);
});

test('nothing outside the folder can be read', async () => {
  for (const target of ['/../package.json', '/%2e%2e/package.json', '/assets/..%2f..%2fpackage.json', '/%ff']) {
    assert.ok([400, 404].includes(await raw(target)), target);
  }
});

test('security headers allow our own live connection and https pictures only', async () => {
  const { headers } = await fetch(base + '/');
  const csp = headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /connect-src 'self'/);
  assert.match(csp, /img-src 'self' data: https:/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  assert.equal(headers.get('referrer-policy'), 'no-referrer');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
});
