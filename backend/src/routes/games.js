import { Router } from 'express';
import { gameResults } from '../services/historyService.js';

export function gameRoutes({ engine, requireUser }) {
  const router = Router();
  router.get('/:uid/results', requireUser, async (req, res) => res.json(await gameResults(req.userId, req.params.uid, engine)));
  return router;
}
