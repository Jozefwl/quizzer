import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App.jsx';
import * as session from '../lib/session.js';
import { lastSocket, multipleQuestion, sockets, stateOf } from '../test/fakeSocket.js';
import { renderApp } from '../test/render.jsx';
import { fakeServer, fakeSession } from '../test/server.js';

vi.mock('socket.io-client', () => import('../test/fakeSocket.js'));
beforeEach(() => { sockets.length = 0; session.clear(); });
afterEach(() => vi.unstubAllGlobals());

const hostState = (phase, changes) => stateOf(phase, { joinCode: 'ABCD2345', players: ['Jana', 'Peter'], overview: null, ...changes });
async function open(state) {
  session.start(fakeSession());
  renderApp(<App />, { route: '/host/g1' });
  await waitFor(() => expect(sockets).toHaveLength(1));
  await lastSocket().open(state);
  return lastSocket();
}
const overviewOf = () => [{
  question: { id: 'q1', type: 'yesno', title: 'Docker?', imageUrl: '', options: [{ id: 'yes', text: '' }, { id: 'no', text: '' }] },
  answered: 2, options: [{ id: 'yes', count: 2, percent: 100, names: ['Jana', 'Peter'] }, { id: 'no', count: 0, percent: 0, names: [] }],
}];

test('the lobby shows a QR code, the address, the people and a start button', async () => {
  const socket = await open(hostState('lobby'));
  expect(await socket.readAuth()).toMatchObject({ role: 'host', gameUid: 'g1' });
  expect(screen.getByRole('img', { name: 'QR code for joining the quiz' })).toHaveAttribute('data-url', `${location.origin}/play/ABCD2345`);
  expect(screen.getByText(/\/play\/ABCD2345/)).toBeInTheDocument();
  expect(screen.getByText('Jana')).toBeInTheDocument();
  await socket.receive('game:progress', { index: -1, connected: 3, answered: 0, players: ['Jana', 'Peter', '<b>Eva</b>'] });
  expect(screen.getByText('<b>Eva</b>')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Begin' }));
  expect(socket.sent).toEqual([['host:start', undefined]]);
});

test('during a question there are options, time and progress, but no percentages and no names', async () => {
  const socket = await open(hostState('question'));
  expect(screen.getByRole('heading', { name: 'Tabs or spaces?' })).toBeInTheDocument();
  expect(screen.getByText('Question 1 of 3')).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('20');
  expect(screen.getByText('Tabs')).toBeInTheDocument();
  await socket.receive('game:progress', { index: 0, connected: 12, answered: 10, players: ['Jana'] });
  expect(screen.getByText('10 of 12 answered')).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('%');
  expect(document.body).not.toHaveTextContent('Jana');
  expect(screen.getByRole('img', { name: 'QR code for joining the quiz' })).toBeInTheDocument();
});

test('a picture that does not load disappears', async () => {
  const state = hostState('question');
  await open({ ...state, question: { ...state.question, imageUrl: 'https://example.test/gone.png' } });
  const picture = document.querySelector('main img');
  expect(picture).toHaveAttribute('src', 'https://example.test/gone.png');
  fireEvent.error(picture);
  expect(document.querySelector('main img')).toBeNull();
  expect(screen.getByText('Tabs')).toBeInTheDocument();
});

test('closing the vote says which phase the creator saw', async () => {
  const socket = await open(hostState('question'));
  await userEvent.click(screen.getByRole('button', { name: 'Close voting' }));
  expect(socket.sent).toEqual([['host:skip', { phase: 'question', index: 0 }]]);
});

test('results show percentages and counts', async () => {
  await open(hostState('result'));
  const rows = screen.getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('Tabs');
  expect(rows[0]).toHaveTextContent('75 %');
  expect(rows[0]).toHaveTextContent('Votes: 3');
  expect(screen.queryByText(/total can go over 100/)).not.toBeInTheDocument();
});

test('results of a multiple choice explain the sum', async () => {
  await open(hostState('result', { question: multipleQuestion }));
  expect(screen.getByText(/total can go over 100/)).toBeInTheDocument();
});

test('ending the game asks first', async () => {
  const socket = await open(hostState('question'));
  await userEvent.click(screen.getByRole('button', { name: 'End quiz' }));
  expect(socket.sent).toEqual([]);
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End quiz' }));
  expect(socket.sent).toEqual([['host:end', undefined]]);
});

test('the final overview shows names at the answers and can scroll by itself', async () => {
  await open(hostState('finished', { overview: overviewOf() }));
  expect(screen.getByRole('heading', { name: 'Docker?' })).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')[0]).toHaveTextContent(/Yes.*100 %.*Jana.*Peter/);
  expect(screen.queryByRole('img', { name: /QR/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Autoscroll' }));
  expect(screen.getByRole('button', { name: 'Stop scrolling' })).toBeInTheDocument();
  await userEvent.pointer(document.body);
  window.dispatchEvent(new Event('wheel'));
  expect(await screen.findByRole('button', { name: 'Autoscroll' })).toBeInTheDocument();
});

test('a lost connection is visible', async () => {
  const socket = await open(hostState('question'));
  await socket.receive('disconnect', 'transport close');
  expect(screen.getByText('Reconnecting…')).toBeInTheDocument();
  await socket.receive('connect');
  expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument();
});

test("somebody else's game is not found", async () => {
  session.start(fakeSession());
  renderApp(<App />, { route: '/host/g1' });
  await waitFor(() => expect(sockets).toHaveLength(1));
  lastSocket().active = false;
  await lastSocket().receive('connect_error', new Error('not_found'));
  expect(await screen.findByText('Page not found.')).toBeInTheDocument();
});

test('the history leads to old results with names', async () => {
  session.start(fakeSession());
  const game = { uid: 'g1', title: 'My quiz', startedAt: '2026-12-26T10:00:00Z', endedAt: '2026-12-26T10:10:00Z', quizRunning: false, players: 2 };
  fakeServer({
    'GET /api/quizzes/quiz1/games': () => [200, { games: [game] }],
    'GET /api/games/g1/results': () => [200, { game, overview: overviewOf() }],
  });
  renderApp(<App />, { route: '/quiz/quiz1/results' });
  await userEvent.click(await screen.findByRole('link', { name: /People: 2/ }));
  expect(await screen.findByRole('heading', { name: 'Docker?' })).toBeInTheDocument();
  expect(screen.getByText('Jana')).toBeInTheDocument();
});

test('after a reconnect the fresh state wins over old progress', async () => {
  const socket = await open(hostState('question'));
  await socket.receive('game:progress', { index: 0, connected: 20, answered: 5, players: [] });
  await socket.receive('disconnect', 'transport close');
  await socket.open(hostState('question', { connected: 20, answered: 18 }));
  expect(screen.getByText('18 of 20 answered')).toBeInTheDocument();
});
