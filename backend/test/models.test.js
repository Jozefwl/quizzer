import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startTestApp } from './helpers.js';
import { Answer } from '../src/models/Answer.js';
import { Game } from '../src/models/Game.js';
import { newJoinCode } from '../src/lib/ids.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());

const id = () => new mongoose.Types.ObjectId();
const duplicate = { code: 11000 };

test('one player has at most one answer per question', async () => {
  const answer = { gameId: id(), playerId: id(), questionId: 'q1', optionIds: ['a'] };
  await Answer.create(answer);
  await assert.rejects(Answer.create({ ...answer, optionIds: ['b'] }), duplicate);
  await Answer.create({ ...answer, questionId: 'q2' });
});

test('one quiz has at most one running game, finished ones do not count', async () => {
  const game = { quizId: id(), ownerId: id(), title: 'T', questions: [] };
  const first = await Game.create(game);
  await assert.rejects(Game.create(game), duplicate);
  first.quizRunning = false;
  await first.save();
  await Game.create(game);
});

test('join codes are 8 characters without lookalikes', () => {
  for (let i = 0; i < 500; i++) assert.match(newJoinCode(), /^[A-HJKMNP-Z2-9]{8}$/);
});
