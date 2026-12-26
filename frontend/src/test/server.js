import { vi } from 'vitest';

/**
 * Stand-in for the backend. Routes are { 'GET /api/x': handler }.
 * A handler returns [status, body], or throws to imitate a broken connection.
 */
export function fakeServer(routes) {
  const calls = [];
  vi.stubGlobal('fetch', async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : undefined;
    const call = { method, url, body, token: options.headers?.Authorization?.replace('Bearer ', '') };
    calls.push(call);
    const handler = routes[`${method} ${url}`];
    if (!handler) throw new Error(`no fake route for ${method} ${url}`);
    const [status, data] = await handler(call);
    return new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  });
  return { calls, count: (method, url) => calls.filter((c) => c.method === method && c.url === url).length };
}

/** A token that looks real enough to read its lifetime. */
export function fakeToken(label = 'x', seconds = 1800) {
  const iat = Math.floor(Date.now() / 1000);
  return `h.${btoa(JSON.stringify({ iat, exp: iat + seconds, label }))}.s`;
}
export const fakeSession = (label, seconds) => ({ accessToken: fakeToken(label, seconds), user: { uid: 'u1', username: 'jozef', email: 'j@example.test' } });
