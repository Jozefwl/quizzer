import { act } from '@testing-library/react';

/** Replaces socket.io-client in tests: vi.mock('socket.io-client', () => import('../test/fakeSocket.js')) */
export const sockets = [];
export const lastSocket = () => sockets.at(-1);

export function io(options) {
  const handlers = {};
  const socket = {
    options, connected: false, active: true, sent: [], closed: false, connects: 0,
    reply: () => ({ ok: true }),
    on(event, handler) { (handlers[event] ??= []).push(handler); return socket; },
    connect() { socket.connects++; return socket; },
    close() { socket.closed = true; },
    timeout: () => ({
      emitWithAck: async (event, payload) => { socket.sent.push([event, payload]); return socket.reply(event, payload); },
    }),
    /** What the server would send. */
    receive: (event, payload) => act(async () => { for (const handler of handlers[event] ?? []) await handler(payload); }),
    async open(state) {
      socket.connected = true;
      await socket.receive('connect');
      if (state) await socket.receive('game:state', state);
    },
    readAuth: () => new Promise((resolve) => options.auth(resolve)),
  };
  sockets.push(socket);
  return socket;
}

const QUESTION = {
  id: 'q1', type: 'single', title: 'Tabs or spaces?', imageUrl: '',
  options: [{ id: 'a', text: 'Tabs' }, { id: 'b', text: 'Spaces' }], answerSeconds: 20, resultSeconds: 8,
};
/** Game state as the backend sends it. */
export function stateOf(phase, changes = {}) {
  const now = Date.now();
  return {
    uid: 'g1', title: 'My quiz', phase, quizRunning: phase !== 'finished', index: phase === 'lobby' ? -1 : 0, total: 3,
    question: phase === 'question' || phase === 'result' ? QUESTION : null,
    serverNow: now, phaseEndsAt: { question: now + 20_000, result: now + 8_000 }[phase] ?? null,
    connected: 2, answered: 0,
    results: phase === 'result' ? { answered: 4, options: [{ id: 'a', count: 3, percent: 75 }, { id: 'b', count: 1, percent: 25 }] } : null,
    ...changes,
  };
}
export const multipleQuestion = { ...QUESTION, id: 'q2', type: 'multiple', title: 'What do you know?' };
