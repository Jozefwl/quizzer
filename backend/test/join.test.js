import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser, createQuiz, joinGame } from './helpers.js';
import { Player } from '../src/models/Player.js';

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
const join = (name, code = game.joinCode) => app.request('POST', `/api/join/${code}`, { body: { name } });

test('the owner starts a game over the API, others cannot', async () => {
  const other = await registerUser(app);
  const path = `/api/quizzes/${quiz.uid}/games`;
  const res = await app.request('POST', path, { token: owner.token });
  assert.equal(res.status, 201);
  assert.equal(res.body.gameUid, game.uid, 'a running game is reopened');
  assert.equal((await app.request('POST', path, { token: other.token })).status, 404);
});

test('people can join in the lobby and in the middle of the game', async () => {
  const jana = await join('Jana');
  assert.equal(jana.status, 201);
  assert.equal(jana.body.player.name, 'Jana');
  assert.ok(jana.body.playerToken);
  await app.engine.start(game.uid);
  assert.equal((await join('Late', game.joinCode.toLowerCase())).status, 201);
});

test('the door is closed after the end', async () => {
  assert.deepEqual((await app.request('GET', `/api/join/${game.joinCode}`)).body, { running: true, title: 'Sample' });
  await app.engine.end(game.uid);
  assert.deepEqual((await app.request('GET', `/api/join/${game.joinCode}`)).body, { running: false, title: null });
  const res = await join('Late');
  assert.equal(res.status, 410);
  assert.equal(res.body.error, 'game_over');
});

test('an unknown code is a 404', async () => {
  assert.equal((await join('Jana', 'NOPE2345')).status, 404);
  assert.equal((await app.request('GET', '/api/join/NOPE2345')).status, 404);
});

test('odd names are cleaned up, not trusted', async () => {
  for (const bad of ['', '   ', '\u200b\u0007', null, 5, { $ne: 1 }]) assert.equal((await join(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await join('  Jana \n  Nová ')).body.player.name, 'Jana Nová');
  assert.equal([...(await join('🙂'.repeat(200))).body.player.name].length, 30);
  assert.equal((await join('<b>x</b>')).body.player.name, '<b>x</b>');
});

test('people with the same name get a number', async () => {
  const names = [];
  for (const name of ['Jana', 'jana', 'JANA']) names.push((await joinGame(app, game.joinCode, name)).player.name);
  assert.deepEqual(names, ['Jana', 'jana (2)', 'JANA (3)']);
});

test('a whole classroom behind one IP address gets in at once', async () => {
  const results = await Promise.all(Array.from({ length: 60 }, (_, i) => join(i % 2 ? 'Same' : `Person ${i}`)));
  assert.ok(results.every((r) => r.status === 201));
  assert.equal(new Set(results.map((r) => r.body.player.name)).size, 60);
});

test('a number that is already taken is skipped and a huge one does not matter', async () => {
  const names = [];
  for (const name of ['Jana', 'Jana (2)', 'Jana (99999999999999999999)', 'Jana', 'Jana']) names.push((await joinGame(app, game.joinCode, name)).player.name);
  assert.deepEqual(names.slice(3), ['Jana (3)', 'Jana (4)']);
});

test('the thousandth Jana does not cost a thousand tries', async (t) => {
  await Player.insertMany(Array.from({ length: 300 }, (_, i) => ({ gameId: game._id, name: `Jana (${i})`, nameKey: i ? `jana (${i + 1})` : 'jana' })));
  const create = t.mock.method(Player, 'create');
  assert.equal((await join('Jana')).body.player.name, 'Jana (301)');
  assert.ok(create.mock.callCount() <= 2, `${create.mock.callCount()} tries`);
});

test('a game has room for 500 people', async () => {
  await Player.insertMany(Array.from({ length: 500 }, (_, i) => ({ gameId: game._id, name: `P${i}`, nameKey: `p${i}` })));
  const res = await join('Late');
  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'game_full');
});
