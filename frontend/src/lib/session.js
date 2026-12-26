import { useSyncExternalStore } from 'react';
import { send } from './http.js';

/*
 * Who is signed in. The access token lives only in memory, for 30 minutes.
 * The refresh token is in a cookie JavaScript cannot see. The browser adds it to
 * /api/auth/refresh by itself and we get a new access token.
 */
const HINT = 'quizzer-signed-in'; // only says "it is worth asking", it is not a secret
const RENEW_BEFORE_MS = 60_000;

let user = null;
let token = null;
let renewAt = 0;
let refreshing = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

/** Lifetime from the token itself, so a wrong clock on the device does not matter. */
function lifetimeMs(jwt) {
  const { iat, exp } = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  return (exp - iat) * 1000;
}

export function start(session) {
  user = session.user;
  token = session.accessToken;
  renewAt = Date.now() + lifetimeMs(token) - RENEW_BEFORE_MS;
  localStorage.setItem(HINT, '1');
  notify();
}

export function clear() {
  user = null;
  token = null;
  localStorage.removeItem(HINT);
  notify();
}

/** Many callers may need a new token at once. They all wait for the same request. */
export function refresh() {
  refreshing ??= send('/api/auth/refresh', { method: 'POST' })
    .then(start, (error) => {
      if (error.status === 401) clear();
      throw error;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function getFreshToken() {
  if (Date.now() >= renewAt) await refresh();
  return token;
}

/** After a page reload the memory is empty. Ask for a new token if somebody was signed in. */
export async function restore() {
  if (user || !localStorage.getItem(HINT)) return;
  await refresh().catch(() => {});
}

export async function logOut() {
  await send('/api/auth/logout', { method: 'POST' });
  clear();
}

export const getUser = () => user;
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useUser = () => useSyncExternalStore(subscribe, getUser);
