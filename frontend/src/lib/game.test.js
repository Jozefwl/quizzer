import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { secondsLeft } from './countdown.js';
import { createAutoscroll } from './autoscroll.js';
import { connectGame } from './gameSocket.js';
import { ApiError } from './http.js';
import { lastSocket, sockets, stateOf } from '../test/fakeSocket.js';

vi.mock('socket.io-client', () => import('../test/fakeSocket.js'));
beforeEach(() => { sockets.length = 0; });
afterEach(() => vi.useRealTimers());

test('the countdown trusts the server, not the clock of the device', () => {
  // The device is five minutes ahead: serverNow and receivedAt have nothing in common.
  const state = { phaseEndsAt: 1_020_000, serverNow: 1_000_000, receivedAt: 1_300_000 };
  expect(secondsLeft(state, 1_300_000)).toBe(20);
  expect(secondsLeft(state, 1_305_500)).toBe(15);
  expect(secondsLeft(state, 1_319_999)).toBe(1);
  expect(secondsLeft(state, 1_320_000)).toBe(0);
  expect(secondsLeft(state, 1_999_999)).toBe(0);
  expect(secondsLeft({ ...state, phaseEndsAt: null }, 1_300_000)).toBeNull();
});

function start(changes = {}) {
  const heard = { states: [], online: [], closed: [] };
  const game = connectGame({
    getAuth: async () => ({ role: 'host', token: 't' }),
    onState: (state) => heard.states.push(state), onStatus: (online) => heard.online.push(online), onClosed: (code) => heard.closed.push(code), ...changes,
  });
  return { game, heard, socket: lastSocket() };
}

test('every reconnect asks for a fresh token', async () => {
  let number = 0;
  const { socket } = start({ getAuth: async () => ({ role: 'host', token: `token-${++number}` }) });
  expect(await socket.readAuth()).toMatchObject({ token: 'token-1' });
  expect(await socket.readAuth()).toMatchObject({ token: 'token-2' });
});

test('without a network it keeps asking for the token instead of giving up', async () => {
  vi.useFakeTimers();
  let online = false;
  const { socket, heard } = start({ getAuth: async () => { if (!online) throw new ApiError(0, 'network'); return { token: 'ok' }; } });
  const auth = socket.readAuth();
  await vi.advanceTimersByTimeAsync(5000);
  online = true;
  await vi.advanceTimersByTimeAsync(3000);
  expect(await auth).toEqual({ token: 'ok' });
  expect(heard.closed).toEqual([]);
});

test('a message from an earlier phase that comes late is ignored', async () => {
  const { socket, heard } = start();
  await socket.open(stateOf('question'));
  await socket.receive('game:state', stateOf('result'));
  await socket.receive('game:state', stateOf('question'));
  await socket.receive('game:state', stateOf('question', { index: 1 }));
  await socket.receive('game:state', stateOf('finished', { index: 1 }));
  await socket.receive('game:state', stateOf('result', { index: 1 }));
  expect(heard.states.map((s) => [s.phase, s.index])).toEqual([['question', 0], ['result', 0], ['question', 1], ['finished', 1]]);
});

test('refusal ends the attempts, a server problem does not', async () => {
  vi.useFakeTimers();
  const { socket, heard } = start();
  socket.active = false;
  const retried = socket.receive('connect_error', new Error('server_error'));
  await vi.advanceTimersByTimeAsync(3000);
  expect(socket.connects).toBe(1);
  expect(heard.closed).toEqual([]);
  await socket.receive('connect_error', new Error('not_found'));
  expect(heard.closed).toEqual(['not_found']);
});

test('a restart of the backend leads to a new connection', async () => {
  const { socket, heard } = start();
  await socket.open(stateOf('lobby'));
  socket.connected = false;
  await socket.receive('disconnect', 'io server disconnect');
  expect(heard.online).toEqual([true, false]);
  expect(socket.connects).toBe(1);
});

test('autoscroll moves slowly down and stops at a wheel, a touch or a key', () => {
  vi.useFakeTimers();
  for (const event of ['wheel', 'touchstart', 'keydown']) {
    const box = { scrollTop: 0, scrollHeight: 5000, clientHeight: 1000 };
    const onStop = vi.fn();
    const scroll = createAutoscroll(box, { pixelsPerSecond: 50, onStop });
    scroll.start();
    vi.advanceTimersByTime(2000);
    expect(box.scrollTop).toBeGreaterThan(80);
    expect(box.scrollTop).toBeLessThan(110);
    window.dispatchEvent(new Event(event));
    expect(onStop).toHaveBeenCalledTimes(1);
    const stoppedAt = box.scrollTop;
    vi.advanceTimersByTime(2000);
    expect(box.scrollTop).toBe(stoppedAt);
  }
});

test('autoscroll stops by itself at the bottom', () => {
  vi.useFakeTimers();
  const box = { scrollTop: 3990, scrollHeight: 5000, clientHeight: 1000 };
  const onStop = vi.fn();
  createAutoscroll(box, { pixelsPerSecond: 50, onStop }).start();
  vi.advanceTimersByTime(1000);
  expect(onStop).toHaveBeenCalledTimes(1);
});

test('a network that blocks WebSockets gets ordinary requests instead', () => {
  const { socket } = start();
  expect(socket.options).toMatchObject({ transports: ['websocket', 'polling'], tryAllTransports: true });
});
