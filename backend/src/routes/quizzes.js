import { Router } from 'express';
import { validate } from '../lib/validate.js';
import { createSchema, duplicateSchema, saveSchema, shareSchema } from '../schemas/quiz.js';
import { deleteQuiz } from '../services/deleteService.js';
import { listGames } from '../services/historyService.js';
import { exportQuiz, importQuiz } from '../services/quizRules.js';
import {
  conflict, createQuiz, duplicateQuiz, findOwnQuiz, listQuizzes, quizView, saveQuiz,
} from '../services/quizService.js';
import { setShare } from '../services/shareService.js';
import { Quiz } from '../models/Quiz.js';

export function quizRoutes({ config, engine, requireUser }) {
  const router = Router();
  router.use(requireUser);
  const view = (quiz) => quizView(quiz, config);

  router.get('/', async (req, res) => res.json({ quizzes: await listQuizzes(req.userId) }));

  router.post('/', async (req, res) => {
    res.status(201).json(view(await createQuiz(req.userId, validate(createSchema, req.body))));
  });

  router.post('/import', async (req, res) => {
    res.status(201).json(view(await Quiz.create({ ownerId: req.userId, ...importQuiz(req.body) })));
  });

  router.get('/:uid', async (req, res) => res.json(view(await findOwnQuiz(req.userId, req.params.uid))));

  router.put('/:uid', async (req, res) => {
    const { saved, newer } = await saveQuiz(req.userId, req.params.uid, validate(saveSchema, req.body));
    if (!saved) throw conflict(view(newer));
    res.json(view(saved));
  });

  router.delete('/:uid', async (req, res) => {
    await deleteQuiz(await findOwnQuiz(req.userId, req.params.uid));
    res.status(204).end();
  });

  router.get('/:uid/export', async (req, res) => {
    const quiz = await findOwnQuiz(req.userId, req.params.uid);
    res.attachment('quiz.json').json(exportQuiz(quiz));
  });

  router.post('/:uid/duplicate', async (req, res) => {
    res.status(201).json(view(await duplicateQuiz(req.userId, req.params.uid, validate(duplicateSchema, req.body))));
  });

  router.put('/:uid/share', async (req, res) => {
    const { share } = validate(shareSchema, req.body);
    const { quiz } = view(await setShare(req.userId, req.params.uid, share));
    res.json({ share: quiz.share, shareUrl: quiz.shareUrl });
  });

  router.get('/:uid/games', async (req, res) => {
    res.json({ games: await listGames(await findOwnQuiz(req.userId, req.params.uid)) });
  });

  // Opens a new game, or the one that is already running.
  router.post('/:uid/games', async (req, res) => {
    const game = await engine.create(await findOwnQuiz(req.userId, req.params.uid));
    res.status(201).json({ gameUid: game.uid });
  });

  return router;
}
