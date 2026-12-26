import test, { before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { io } from 'socket.io-client';
import { startTestApp, registerUser, createQuiz, joinGame, JWT_SECRET } from './helpers.js';

let app, owner, game, sockets;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => {
  app.engine.stop();
  await app.clear();
  sockets = [];
  owner = await registerUser(app);
  game = await app.engine.create(await createQuiz(app, owner));
});
afterEach(() => sockets.forEach((socket) => socket.close()));

/** Connect and remember everything the server sends. */
function connect(auth) {
  const socket = io(app.url, { auth, transports: ['websocket'], reconnection: false });
  sockets.push(socket);
  const seen = { states: [], progress: [] };
  socket.on('game:state', (state) => seen.states.push(state));
  socket.on('game:progress', (progress) => seen.progress.push(progress));
  return {
    socket, seen,
    state: () => seen.states.at(-1),
    send: (event, payload) => socket.timeout(2000).emitWithAck(event, payload),
    error: () => new Promise((resolve, reject) => {
      socket.once('connect_error', (error) => resolve(error.message));
      socket.once('game:state', () => reject(new Error('should not connect')));
    }),
  };
}
async function until(check, what = check.toString()) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`never happened: ${what}`);
}
async function host() {
  const client = connect({ role: 'host', token: owner.token, gameUid: game.uid });
  await until(() => client.state());
  return client;
}
async function player(name) {
  const { playerToken } = await joinGame(app, game.joinCode, name);
  const client = connect({ role: 'player', token: playerToken });
  await until(() => client.state());
  return { ...client, playerToken };
}

test('everyone gets the state on arrival and every change after it', async () => {
  const screen = await host();
  const [jana, peter] = [await player('Jana'), await player('Peter')];
  assert.equal(jana.state().phase, 'lobby');
  await until(() => screen.seen.progress.at(-1)?.connected === 2);
  assert.deepEqual(screen.seen.progress.at(-1).players, ['Jana', 'Peter']);

  assert.deepEqual(await screen.send('host:start'), { ok: true });
  for (const client of [screen, jana, peter]) await until(() => client.state().phase === 'question');
  await app.clock.advance(20_000);
  for (const client of [screen, jana, peter]) await until(() => client.state().phase === 'result');
  assert.ok(jana.state().results);
});

test('a vote is confirmed to the phone and counted on the big screen', async () => {
  const [screen, jana] = [await host(), await player('Jana')];
  await screen.send('host:start');
  await until(() => jana.state().phase === 'question');
  const { question } = jana.state();
  const vote = (i) => jana.send('answer:submit', { questionId: question.id, optionIds: [question.options[i].id] });
  assert.deepEqual(await vote(0), { status: 'accepted' });
  await until(() => screen.seen.progress.at(-1)?.answered === 1);
  assert.deepEqual(await vote(1), { status: 'updated' });
  assert.deepEqual(await vote(1), { status: 'unchanged' });
  await app.clock.advance(20_000);
  assert.deepEqual(await vote(0), { status: 'too_late' });
});

test('a phone that lost its connection is the same person again', async () => {
  const [screen, jana] = [await host(), await player('Jana')];
  await screen.send('host:start');
  await until(() => jana.state().phase === 'question');
  const { question } = jana.state();
  await jana.send('answer:submit', { questionId: question.id, optionIds: [question.options[2].id] });
  await until(() => screen.seen.progress.at(-1)?.answered === 1);
  const before = screen.seen.progress.length;
  jana.socket.close();
  await until(() => screen.seen.progress.length > before);
  const again = connect({ role: 'player', token: jana.playerToken });
  await until(() => again.state());
  assert.deepEqual(again.state().yourAnswer, [question.options[2].id]);
});

test('two tabs of one person count once', async () => {
  const [screen, jana] = [await host(), await player('Jana')];
  const second = connect({ role: 'player', token: jana.playerToken });
  await until(() => second.state());
  await until(() => screen.seen.progress.length >= 2);
  assert.equal(screen.seen.progress.at(-1).connected, 1);
  second.socket.close();
  await until(() => screen.seen.progress.length >= 3);
  assert.equal(screen.seen.progress.at(-1).connected, 1);
});

test('names and progress never reach the phones', async () => {
  const jana = await player('Jana');
  await player('Peter-secret');
  await app.engine.start(game.uid);
  await app.engine.end(game.uid);
  await until(() => jana.state().phase === 'finished');
  assert.deepEqual(jana.seen.progress, []);
  assert.ok(!JSON.stringify(jana.seen.states).includes('Peter-secret'));
});

test('a player cannot control the game', async () => {
  const jana = await player('Jana');
  for (const event of ['host:start', 'host:skip', 'host:end']) assert.deepEqual(await jana.send(event), { ok: false });
  assert.equal((await app.engine.snapshot(game.uid, { role: 'host' })).phase, 'lobby');
});

test('only the owner with a fresh token may host', async () => {
  const stranger = await registerUser(app);
  const expired = jwt.sign({ sub: jwt.decode(owner.token).sub }, JWT_SECRET, { audience: 'user', expiresIn: -1 });
  const { playerToken } = await joinGame(app, game.joinCode, 'Jana');
  const as = (token) => connect({ role: 'host', token, gameUid: game.uid }).error();
  assert.equal(await as(stranger.token), 'not_found');
  assert.equal(await as(expired), 'unauthorized');
  assert.equal(await as(playerToken), 'unauthorized');
  assert.equal(await connect({ role: 'player', token: owner.token }).error(), 'unauthorized');
  assert.equal(await connect({}).error(), 'unauthorized');
  await host();
});

test('a ticket for one game does not work in another', async () => {
  const other = await app.engine.create(await createQuiz(app, owner));
  const jana = await player('Jana');
  await app.engine.start(other.uid);
  const { question } = await app.engine.snapshot(other.uid, { role: 'host' });
  assert.deepEqual(await jana.send('answer:submit', { questionId: question.id, optionIds: [question.options[0].id] }), { status: 'invalid' });
});

test('strange messages do not hurt the server', async () => {
  const [screen, jana] = [await host(), await player('Jana')];
  for (const payload of [undefined, null, 5, { questionId: { $ne: 1 } }]) {
    assert.deepEqual(await jana.send('answer:submit', payload), { status: 'invalid' });
    jana.socket.emit('answer:submit', payload);
  }
  assert.deepEqual(await screen.send('host:skip', null), { ok: true });
  assert.equal((await app.request('GET', '/healthz')).status, 200);
});

test('after many quick taps the last one wins', async () => {
  const [screen, jana] = [await host(), await player('Jana')];
  await screen.send('host:start');
  await until(() => jana.state().phase === 'question');
  const { question } = jana.state();
  const vote = (i) => jana.send('answer:submit', { questionId: question.id, optionIds: [question.options[i].id] });
  for (let round = 0; round < 15; round++) {
    const last = round % 3;
    await Promise.all([vote((last + 1) % 3), vote((last + 2) % 3), vote((last + 1) % 3), vote(last)]);
    const { yourAnswer } = await app.engine.snapshot(game.uid, { role: 'player', playerId: jwt.decode(jana.playerToken).sub });
    assert.deepEqual([...yourAnswer], [question.options[last].id], `round ${round}`);
  }
});

test('a person who voted and locked the phone still counts', async () => {
  const [screen, jana, peter] = [await host(), await player('Jana'), await player('Peter')];
  await screen.send('host:start');
  await until(() => jana.state().phase === 'question' && peter.state().phase === 'question');
  const { question } = jana.state();
  for (const phone of [jana, peter]) await phone.send('answer:submit', { questionId: question.id, optionIds: [question.options[0].id] });
  jana.socket.close();
  await new Promise((resolve) => setTimeout(resolve, 100));
  const progress = await app.engine.progress(game.uid);
  assert.deepEqual([progress.answered, progress.connected], [2, 2]);
  const seen = await app.engine.snapshot(game.uid, { role: 'host' });
  assert.deepEqual([seen.answered, seen.connected], [2, 2]);
});
