import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser, createQuiz, joinGame } from './helpers.js';
import { submitAnswer } from '../src/services/answerService.js';
import { Player } from '../src/models/Player.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());

test('the owner finds results with names in the history, nobody else does', async () => {
  const [owner, stranger] = [await registerUser(app), await registerUser(app)];
  const quiz = await createQuiz(app, owner);
  const game = await app.engine.create(quiz);
  const { player } = await joinGame(app, game.joinCode, 'Jana');
  const { _id } = await Player.findOne({ uid: player.uid });
  await app.engine.start(game.uid);
  const q = game.questions[0];
  await submitAnswer({ gameId: game._id, playerId: _id, questionId: q.id, optionIds: [q.options[1].id], now: app.clock.now() });

  const get = (path, user) => app.request('GET', path, { token: user.token });
  const results = `/api/games/${game.uid}/results`;
  assert.equal((await get(results, owner)).status, 409, 'not while the game is running');
  await app.engine.end(game.uid);

  const res = await get(results, owner);
  assert.equal(res.status, 200);
  assert.equal(res.body.game.players, 1);
  assert.deepEqual(res.body.overview[0].options.map((o) => o.names), [[], ['Jana'], []]);

  const history = await get(`/api/quizzes/${quiz.uid}/games`, owner);
  assert.deepEqual(history.body.games.map((g) => [g.uid, g.players, g.quizRunning]), [[game.uid, 1, false]]);

  assert.equal((await get(results, stranger)).status, 404);
  assert.equal((await get(`/api/quizzes/${quiz.uid}/games`, stranger)).status, 404);
  assert.equal((await app.request('GET', results)).status, 401);
});
