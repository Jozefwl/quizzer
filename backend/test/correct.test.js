import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser, createQuiz, joinGame } from './helpers.js';
import { Player } from '../src/models/Player.js';
import { submitAnswer } from '../src/services/answerService.js';

const CONTENT = {
  title: 'Maths',
  questions: [{ type: 'correct', title: '2 + 2?', options: ['3', '4', '5'], correct: 2, answerSeconds: 20, resultSeconds: 8 }],
};
let app, owner, quiz, game, rightId;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => {
  app.engine.stop();
  await app.clear();
  owner = await registerUser(app);
  quiz = await createQuiz(app, owner, CONTENT);
  rightId = quiz.questions[0].options[1].id;
  game = await app.engine.create(quiz);
});

test('nobody can find the right answer before the time runs out', async () => {
  await joinGame(app, game.joinCode, 'Jana');
  const player = await Player.findOne();
  await app.engine.start(game.uid);
  for (const viewer of [{ role: 'host' }, { role: 'player', playerId: player._id }]) {
    const during = await app.engine.snapshot(game.uid, viewer);
    assert.equal(during.phase, 'question');
    assert.doesNotMatch(JSON.stringify(during), /correct(Id)?":"[^"]/);
    assert.ok(!('correctId' in during.question));
  }
  await app.clock.advance(20_000);
  const { results } = await app.engine.snapshot(game.uid, { role: 'player', playerId: player._id });
  assert.equal(results.correctId, rightId);
});

test('only one option can be chosen and it is a normal vote otherwise', async () => {
  await joinGame(app, game.joinCode, 'Jana');
  const player = await Player.findOne();
  await app.engine.start(game.uid);
  const { id, options } = quiz.questions[0];
  const vote = (optionIds) => submitAnswer({ gameId: game._id, playerId: player._id, questionId: id, optionIds, now: app.clock.now() });
  assert.equal((await vote(options.map((o) => o.id))).status, 'invalid');
  assert.deepEqual(await vote([rightId]), { status: 'accepted' }, 'the reply does not say whether it is right');
});

test('the final overview knows the right answer', async () => {
  await app.engine.start(game.uid);
  await app.engine.end(game.uid);
  const res = await app.request('GET', `/api/games/${game.uid}/results`, { token: owner.token });
  assert.equal(res.body.overview[0].question.correctId, rightId);
});

test('the author sees the right answer, a stranger with the link does not, a copy keeps it', async () => {
  const path = `/api/quizzes/${quiz.uid}`;
  const mine = await app.request('GET', path, { token: owner.token });
  assert.equal(mine.body.quiz.questions[0].correctId, rightId);
  const { shareUrl } = (await app.request('PUT', `${path}/share`, { token: owner.token, body: { share: true } })).body;
  const shareId = shareUrl.split('/').at(-1);
  const seen = await app.request('GET', `/api/shared/${shareId}`);
  assert.ok(!('correctId' in seen.body.quiz.questions[0]));
  const copy = await app.request('POST', `/api/shared/${shareId}/copy`, { token: (await registerUser(app)).token });
  assert.equal(copy.body.quiz.questions[0].correctId, rightId);
  assert.deepEqual(copy.body.problems, []);
});

test('the editor saves the right answer', async () => {
  const path = `/api/quizzes/${quiz.uid}`;
  const { quiz: mine } = (await app.request('GET', path, { token: owner.token })).body;
  const other = mine.questions[0].options[2].id;
  const res = await app.request('PUT', path, { token: owner.token, body: { revision: mine.revision, title: 'T', description: '', questions: [{ ...mine.questions[0], correctId: other }] } });
  assert.equal(res.body.quiz.questions[0].correctId, other);
});
