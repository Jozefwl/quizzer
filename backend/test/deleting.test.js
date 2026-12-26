import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startTestApp, registerUser, createQuiz, joinGame, randomIp, PASSWORD } from './helpers.js';
import { submitAnswer } from '../src/services/answerService.js';
import { Player } from '../src/models/Player.js';

let app, owner, other;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => {
  app.engine.stop();
  await app.clear();
  [owner, other] = [await registerUser(app), await registerUser(app)];
});

/** A running game with one player and one answer. */
async function playedQuiz(user) {
  const quiz = await createQuiz(app, user);
  const game = await app.engine.create(quiz);
  const { player } = await joinGame(app, game.joinCode, 'Jana');
  await app.engine.start(game.uid);
  const q = game.questions[0];
  await submitAnswer({ gameId: game._id, playerId: (await Player.findOne({ uid: player.uid }))._id, questionId: q.id, optionIds: [q.options[0].id], now: app.clock.now() });
  return { quiz, game };
}
async function counts() {
  const names = ['User', 'RefreshToken', 'Quiz', 'Game', 'Player', 'Answer'];
  return Promise.all(names.map((name) => mongoose.model(name).countDocuments()));
}

test('a running game protects its quiz, a finished one goes away with it', async () => {
  const { quiz, game } = await playedQuiz(owner);
  await playedQuiz(other);
  const remove = () => app.request('DELETE', `/api/quizzes/${quiz.uid}`, { token: owner.token });
  const refused = await remove();
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error, 'game_running');
  await app.engine.end(game.uid);
  assert.equal((await remove()).status, 204);
  assert.deepEqual(await counts(), [2, 2, 1, 1, 1, 1], "the other person's data stays");
});

test('deleting an account needs the password and removes everything', async () => {
  const { game } = await playedQuiz(owner);
  await playedQuiz(other);
  const remove = (password) => app.request('DELETE', '/api/auth/me', { token: owner.token, body: { password }, headers: { 'X-Forwarded-For': randomIp() } });
  const wrong = await remove('wrong password');
  assert.equal(wrong.status, 403);
  assert.equal(wrong.body.error, 'wrong_password');
  assert.equal((await remove(PASSWORD)).status, 204);
  assert.deepEqual(await counts(), [1, 1, 1, 1, 1, 1]);
  assert.equal(await app.engine.snapshot(game.uid, { role: 'host' }), null);
  assert.equal((await app.request('GET', '/api/quizzes', { token: owner.token })).status, 401, 'the old token is useless');
  assert.equal(app.clock.pending(), 1, 'only the timer of the other game is left');
});
