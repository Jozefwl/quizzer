import { Router } from 'express';
import { findGameByCode, joinGame } from '../services/joinService.js';

/** The only part of the game open to people without an account. */
export function joinRoutes({ tokens, limits }) {
  const router = Router();
  router.use(limits.join);

  router.get('/:code', async (req, res) => {
    const game = await findGameByCode(req.params.code);
    res.json({ running: game.quizRunning, title: game.quizRunning ? game.title : null });
  });

  router.post('/:code', async (req, res) => {
    const player = await joinGame(req.params.code, req.body?.name);
    const playerToken = tokens.signPlayerToken({ playerId: player._id, gameId: player.gameId, name: player.name });
    res.status(201).json({ playerToken, player: { uid: player.uid, name: player.name } });
  });

  return router;
}
