import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser, createQuiz, joinGame } from './helpers.js';
import { Answer } from '../src/models/Answer.js';
import { Player } from '../src/models/Player.js';
import { submitAnswer } from '../src/services/answerService.js';

let app, game, player, question;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => {
  app.engine.stop();
  await app.clear();
  const quiz = await createQuiz(app, await registerUser(app));
  game = await app.engine.create(quiz);
  player = await Player.findOne({ uid: (await joinGame(app, game.joinCode, 'Jana')).player.uid });
  await app.engine.start(game.uid);
  await loadQuestion();
});

const loadQuestion = async () => { ({ question } = await app.engine.snapshot(game.uid, { role: 'host' })); };
const option = (i) => question.options[i].id;
const send = async (optionIds, questionId = question.id) =>
  (await submitAnswer({ gameId: game._id, playerId: player._id, questionId, optionIds, now: app.clock.now() })).status;

test('first answer, a change and the same thing again', async () => {
  assert.equal(await send([option(0)]), 'accepted');
  assert.equal(await send([option(1)]), 'updated');
  assert.equal(await send([option(1)]), 'unchanged');
  const stored = await Answer.find({ playerId: player._id });
  assert.equal(stored.length, 1);
  assert.deepEqual([...stored[0].optionIds], [option(1)]);
  assert.equal(stored[0].changes, 1);
});

test('the server clock decides what is late', async () => {
  await app.clock.advance(19_999);
  assert.equal(await send([option(0)]), 'accepted');
  await app.clock.advance(1);
  assert.equal(await send([option(1)]), 'too_late');
  await app.clock.advance(8_000);
  assert.equal(await send([option(1)]), 'too_late', 'the old question stays closed during the next one');
});

test('a late answer is refused even when the timer has not fired yet', async () => {
  const late = await submitAnswer({ gameId: game._id, playerId: player._id, questionId: question.id, optionIds: [option(0)], now: app.clock.now() + 20_000 });
  assert.equal(late.status, 'too_late');
});

test('nonsense is refused', async () => {
  for (const bad of [[], ['nope'], [option(0), option(1)], [option(0), option(0)], 'text', null, [{ $ne: 1 }]]) {
    assert.equal(await send(bad), 'invalid', JSON.stringify(bad));
  }
  assert.equal(await send([option(0)], 'unknown-question'), 'invalid');
  assert.equal(await send([option(0)], { $ne: null }), 'invalid');
  assert.equal(await Answer.countDocuments(), 0);
});

test('multiple choice takes more options and ignores their order', async () => {
  await app.clock.advance(28_000);
  await loadQuestion();
  assert.equal(question.type, 'multiple');
  assert.equal(await send([option(2), option(0)]), 'accepted');
  assert.equal(await send([option(0), option(2)]), 'unchanged');
  assert.equal(await send([option(1)]), 'updated');
});

test('twenty taps at once leave one answer', async () => {
  const statuses = await Promise.all(Array.from({ length: 20 }, (_, i) => send([option(i % 3)])));
  assert.equal(statuses.filter((s) => s === 'accepted').length, 1);
  assert.equal(await Answer.countDocuments(), 1);
});
