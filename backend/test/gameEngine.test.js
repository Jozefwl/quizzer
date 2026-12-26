import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser, createQuiz, joinGame, SAMPLE } from './helpers.js';
import { createGameEngine } from '../src/services/gameEngine.js';
import { Game } from '../src/models/Game.js';
import { Player } from '../src/models/Player.js';
import { submitAnswer } from '../src/services/answerService.js';

const HOST = { role: 'host' };
let app, owner, quiz, game;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => {
  app.engine.stop();
  await app.clear();
  owner = await registerUser(app);
  quiz = await createQuiz(app, owner);
  game = await app.engine.create(quiz);
});

const state = (viewer = HOST) => app.engine.snapshot(game.uid, viewer);
const phase = async () => { const s = await state(); return [s.phase, s.index]; };
const seconds = (n) => app.clock.advance(n * 1000);
async function playerFor(name) {
  const { player } = await joinGame(app, game.joinCode, name);
  return Player.findOne({ uid: player.uid });
}

test('a game plays itself from the first question to the end', async () => {
  assert.deepEqual(await phase(), ['lobby', -1]);
  await seconds(60);
  assert.deepEqual(await phase(), ['lobby', -1], 'the lobby waits for the creator');

  await app.engine.start(game.uid);
  assert.deepEqual(await phase(), ['question', 0]);
  await seconds(19.9);
  assert.deepEqual(await phase(), ['question', 0]);
  await seconds(0.1);
  assert.deepEqual(await phase(), ['result', 0]);
  await seconds(8);
  assert.deepEqual(await phase(), ['question', 1]);
  await seconds(10);
  assert.deepEqual(await phase(), ['result', 1]);
  assert.equal((await state()).quizRunning, true);
  await seconds(5);
  const end = await state();
  assert.deepEqual([end.phase, end.quizRunning], ['finished', false]);
  assert.ok((await Game.findOne({ uid: game.uid })).endedAt);
  assert.equal(app.clock.pending(), 0);
});

test('skip closes voting first, then moves on', async () => {
  await app.engine.start(game.uid);
  await app.engine.skip(game.uid, { phase: 'question', index: 0 });
  assert.deepEqual(await phase(), ['result', 0]);
  await app.engine.skip(game.uid, { phase: 'result', index: 0 });
  assert.deepEqual(await phase(), ['question', 1]);
  await seconds(9.9);
  assert.deepEqual(await phase(), ['question', 1], 'the timer of the skipped phase is gone');
});

test('a double click on skip moves only one step', async () => {
  await app.engine.start(game.uid);
  const seen = { phase: 'question', index: 0 };
  await Promise.all([app.engine.skip(game.uid, seen), app.engine.skip(game.uid, seen)]);
  await app.engine.skip(game.uid, seen);
  assert.deepEqual(await phase(), ['result', 0]);
});

test('starting twice does not restart the question', async () => {
  await app.engine.start(game.uid);
  await seconds(15);
  await app.engine.start(game.uid);
  await seconds(5);
  assert.deepEqual(await phase(), ['result', 0]);
});

test('two starts at once give the same game', async () => {
  const other = await createQuiz(app, owner);
  const games = await Promise.all([1, 2, 3, 4].map(() => app.engine.create(other)));
  assert.equal(new Set(games.map((g) => g.uid)).size, 1);
});

test('an unfinished quiz cannot be started', async () => {
  quiz.title = '';
  const draft = await createQuiz(app, owner);
  draft.questions[0].title = ' ';
  await assert.rejects(app.engine.create(draft), { status: 400, code: 'quiz_not_ready', details: { problems: [{ question: 1, code: 'no_question_title' }] } });
});

test('editing the quiz does not change the running game', async () => {
  quiz.questions[0].title = 'Changed';
  await quiz.save();
  await app.engine.start(game.uid);
  assert.equal((await state()).question.title, 'First?');
});

test('after a restart the game goes on where it was', async () => {
  await app.engine.start(game.uid);
  app.engine.stop();
  await seconds(25);
  assert.deepEqual(await phase(), ['question', 0], 'nobody was there to move it');
  const restarted = createGameEngine({ clock: app.clock });
  await restarted.resume();
  await seconds(0);
  assert.deepEqual(await phase(), ['result', 0]);
  await seconds(8);
  assert.deepEqual(await phase(), ['question', 1]);
  restarted.stop();
});

test('a forgotten game closes after four hours', async () => {
  await seconds(4 * 3600 - 1);
  assert.equal((await state()).quizRunning, true);
  await seconds(1);
  assert.equal((await state()).quizRunning, false);
});

test('results appear only after the time runs out', async () => {
  const jana = await playerFor('Jana');
  await app.engine.start(game.uid);
  const { question } = await state();
  await submitAnswer({ gameId: jana.gameId, playerId: jana._id, questionId: question.id, optionIds: [question.options[1].id], now: app.clock.now() });
  assert.equal((await state()).results, null);
  assert.equal((await state()).answered, 1);
  await seconds(20);
  assert.deepEqual((await state()).results.options.map((o) => o.percent), [0, 100, 0]);
});

test('a player sees their own choice but never any name', async () => {
  const jana = await playerFor('Jana-secret');
  const viewer = { role: 'player', playerId: String(jana._id) };
  await app.engine.start(game.uid);
  const { question } = await state();
  await submitAnswer({ gameId: jana.gameId, playerId: jana._id, questionId: question.id, optionIds: [question.options[0].id], now: app.clock.now() });
  assert.deepEqual((await state(viewer)).yourAnswer, [question.options[0].id]);
  for (const step of [0, 20, 8, 10, 5]) {
    await seconds(step);
    assert.ok(!JSON.stringify(await state(viewer)).includes('Jana-secret'));
  }
  assert.equal((await state(viewer)).phase, 'finished');
  assert.deepEqual((await state()).overview[0].options[0].names, ['Jana-secret']);
});

test('a game ended early lists only the questions that were asked', async () => {
  await app.engine.start(game.uid);
  await app.engine.end(game.uid);
  const end = await state();
  assert.equal(end.phase, 'finished');
  assert.equal(end.overview.length, 1);
  assert.equal(end.total, SAMPLE.questions.length);
  assert.equal(app.clock.pending(), 0);
});

test('a timer that fires a moment too early never starts a waiting game', async () => {
  // Real timers may fire a millisecond before their time.
  const hasty = { ...app.clock, setTimeout: (fn, ms) => app.clock.setTimeout(fn, ms - 1) };
  const engine = createGameEngine({ clock: hasty });
  app.engine.stop();
  await engine.resume();
  await seconds(4 * 3600);
  engine.stop();
  const closed = await state();
  assert.deepEqual([closed.phase, closed.index], ['finished', -1]);
});

test('a correction made in the lobby is on the screen after another Start', async () => {
  quiz.questions[0].title = 'Without the typo';
  quiz.title = 'New title';
  const again = await app.engine.create(quiz);
  assert.equal(again.uid, game.uid, 'people who already joined stay');
  await app.engine.start(game.uid);
  const seen = await state();
  assert.equal(seen.title, 'New title');
  assert.equal(seen.question.title, 'Without the typo');
});

test('a started game can be reopened even when its quiz is no longer ready', async () => {
  await app.engine.start(game.uid);
  quiz.questions[0].title = '';
  assert.equal((await app.engine.create(quiz)).uid, game.uid);
});
