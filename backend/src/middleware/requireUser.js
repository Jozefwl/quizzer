import { HttpError } from '../lib/errors.js';
import { User } from '../models/User.js';

/** Let only signed-in creators through. Sets req.user and req.userId. */
export const requireUser = (tokens) => async (req, res, next) => {
  const [kind, token] = (req.get('Authorization') ?? '').split(' ');
  const user = kind === 'Bearer' ? await userFromToken(tokens, token) : null;
  if (!user) throw new HttpError(401, 'unauthorized');
  req.user = user;
  req.userId = user._id;
  next();
};

/** Returns null for a bad token and for an account deleted in the meantime. */
export async function userFromToken(tokens, token) {
  let userId;
  try {
    ({ userId } = tokens.verifyUserToken(token));
  } catch {
    return null;
  }
  // A database error is not "signed out", so it is not caught here.
  return User.findById(userId);
}
