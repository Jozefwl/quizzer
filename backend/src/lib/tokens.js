import jwt from 'jsonwebtoken';

// Both kinds are signed with the same secret. The "audience" keeps them apart,
// so a player's token can never open the creator's part of the app.
const USER = 'user';
const PLAYER = 'player';

export function createTokens(secret) {
  const sign = (payload, audience, expiresIn) => jwt.sign(payload, secret, { algorithm: 'HS256', audience, expiresIn });
  const verify = (token, audience) => jwt.verify(token, secret, { algorithms: ['HS256'], audience });

  return {
    /** Short-lived token of a creator. */
    signUserToken: (user) => sign({ sub: String(user._id) }, USER, '30m'),
    /** Throws when the token is fake, expired or belongs to a player. */
    verifyUserToken: (token) => ({ userId: verify(token, USER).sub }),

    /** Ticket of a player for one game. Anyone can read it, nobody can change it. */
    signPlayerToken: ({ playerId, gameId, name }) => sign({ sub: String(playerId), gameId: String(gameId), name }, PLAYER, '12h'),
    verifyPlayerToken: (token) => {
      const { sub, gameId, name } = verify(token, PLAYER);
      return { playerId: sub, gameId, name };
    },
  };
}
