import { Router } from 'express';
import { Quiz } from '../models/Quiz.js';
import { quizContent, quizView } from '../services/quizService.js';
import { findSharedQuiz, sharedView } from '../services/shareService.js';

export function sharedRoutes({ config, requireUser }) {
  const router = Router();

  router.get('/:shareId', async (req, res) => res.json(sharedView(await findSharedQuiz(req.params.shareId))));

  router.post('/:shareId/copy', requireUser, async (req, res) => {
    const original = await findSharedQuiz(req.params.shareId);
    const copy = await Quiz.create({ ownerId: req.userId, ...quizContent(original) });
    res.status(201).json(quizView(copy, config));
  });

  return router;
}
