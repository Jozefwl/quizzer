import { ApiError, send } from './http.js';
import * as session from './session.js';

export { ApiError };

/** Request as the signed-in creator. An old token is replaced and the request sent once more. */
export async function api(path, options) {
  const token = await session.getFreshToken();
  try {
    return await send(path, { ...options, token });
  } catch (error) {
    if (error.status !== 401) throw error;
  }
  // Another request may have renewed the token while this one was on its way.
  if (await session.getFreshToken() === token) await session.refresh();
  return send(path, { ...options, token: await session.getFreshToken() });
}
