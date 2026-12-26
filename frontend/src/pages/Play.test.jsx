import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App.jsx';
import { lastSocket, multipleQuestion, sockets, stateOf } from '../test/fakeSocket.js';
import { renderApp } from '../test/render.jsx';
import { fakeServer } from '../test/server.js';

vi.mock('socket.io-client', () => import('../test/fakeSocket.js'));
const URL_JOIN = '/api/join/ABCD2345';
const KEY = 'quizzer-player-ABCD2345';
beforeEach(() => { sockets.length = 0; });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const server = (routes = {}) => fakeServer({ [`GET ${URL_JOIN}`]: () => [200, { running: true, title: 'My quiz' }], ...routes });
const openPage = () => renderApp(<App />, { route: '/play/ABCD2345' });

/** Already joined as Jana, with the given state on the phone. */
async function joined(state) {
  server();
  localStorage.setItem(KEY, JSON.stringify({ token: 'ticket', name: 'Jana' }));
  openPage();
  await waitFor(() => expect(sockets).toHaveLength(1));
  await lastSocket().open(state);
  return lastSocket();
}
const option = (name) => screen.getByRole('button', { name: new RegExp(name) });

test('a name is enough to join and the person knows it will be shown', async () => {
  const api = server({ [`POST ${URL_JOIN}`]: ({ body }) => [201, { playerToken: 'ticket', player: { uid: 'p1', name: body.name } }] });
  openPage();
  await userEvent.type(await screen.findByLabelText('Your name'), 'Jana');
  expect(screen.getByText('At the end, your answers appear on the screen with your name.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Join' }));
  await waitFor(() => expect(sockets).toHaveLength(1));
  expect(await lastSocket().readAuth()).toEqual({ role: 'player', token: 'ticket' });
  await lastSocket().open(stateOf('lobby'));
  expect(screen.getByText('You are in, Jana.')).toBeInTheDocument();
  expect(api.calls.at(-1).body).toEqual({ name: 'Jana' });
  expect(JSON.parse(localStorage.getItem(KEY)).token).toBe('ticket');
});

test('a closed game offers no name form', async () => {
  server({ [`GET ${URL_JOIN}`]: () => [200, { running: false, title: null }] });
  openPage();
  expect(await screen.findByText('This poll is over.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Your name')).not.toBeInTheDocument();
});

test('one tap sends a single choice and it can be changed', async () => {
  const socket = await joined(stateOf('question'));
  const answers = ['accepted', 'updated'];
  socket.reply = () => ({ status: answers.shift() });
  await userEvent.click(option('Tabs'));
  expect(socket.sent).toEqual([['answer:submit', { questionId: 'q1', optionIds: ['a'] }]]);
  expect(await screen.findByText('Answer received. You can still change it.')).toBeInTheDocument();
  await userEvent.click(option('Spaces'));
  expect(await screen.findByText('Answer changed.')).toBeInTheDocument();
  expect(option('Spaces')).toHaveAttribute('aria-pressed', 'true');
  expect(option('Tabs')).toHaveAttribute('aria-pressed', 'false');
});

test('a multiple choice is sent only with the button', async () => {
  const socket = await joined(stateOf('question', { question: multipleQuestion }));
  socket.reply = () => ({ status: 'accepted' });
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  await userEvent.click(option('Tabs'));
  await userEvent.click(option('Spaces'));
  expect(socket.sent).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(socket.sent).toEqual([['answer:submit', { questionId: 'q2', optionIds: ['a', 'b'] }]]);
});

test.each([
  ['unchanged', 'We already have this answer.'], ['too_late', 'Time is up.'],
  ['invalid', 'This answer cannot be saved.'], ['error', 'It did not get through. Try again.'],
])('status %s has its own text', async (status, text) => {
  const socket = await joined(stateOf('question'));
  socket.reply = () => ({ status });
  await userEvent.click(option('Tabs'));
  expect(await screen.findByText(text)).toBeInTheDocument();
});

test('a vote that did not go through does not look chosen', async () => {
  const socket = await joined(stateOf('question', { yourAnswer: ['a'] }));
  socket.reply = () => { throw new Error('timeout'); };
  await userEvent.click(option('Spaces'));
  expect(await screen.findByText('It did not get through. Try again.')).toBeInTheDocument();
  expect(option('Tabs')).toHaveAttribute('aria-pressed', 'true');
  expect(option('Spaces')).toHaveAttribute('aria-pressed', 'false');
});

test('after a reload the earlier choice is still there', async () => {
  await joined(stateOf('question', { yourAnswer: ['b'] }));
  expect(option('Spaces')).toHaveAttribute('aria-pressed', 'true');
});

test('the buttons lock when the time runs out', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await joined(stateOf('question'));
  expect(option('Tabs')).toBeEnabled();
  await act(() => vi.advanceTimersByTimeAsync(20_500));
  expect(option('Tabs')).toBeDisabled();
  expect(screen.getByText('Time is up. Results are coming.')).toBeInTheDocument();
});

test('results show percentages and mark the own answer', async () => {
  await joined(stateOf('result', { yourAnswer: ['a'] }));
  const rows = screen.getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent(/Tabs.*75 %.*Your answer/);
  expect(rows[1]).not.toHaveTextContent('Your answer');
});

test('the next question starts clean', async () => {
  const socket = await joined(stateOf('question', { yourAnswer: ['a'] }));
  await socket.receive('game:state', stateOf('question', { index: 1, question: { ...multipleQuestion, type: 'single' }, yourAnswer: null }));
  expect(option('Tabs')).toHaveAttribute('aria-pressed', 'false');
});

test('a lost connection and the end are announced', async () => {
  const socket = await joined(stateOf('question'));
  await socket.receive('disconnect', 'transport close');
  expect(screen.getByText('Reconnecting…')).toBeInTheDocument();
  await socket.open(stateOf('finished'));
  expect(screen.getByText('Thank you, Jana.')).toBeInTheDocument();
});

test('a ticket that is no longer valid is thrown away', async () => {
  server({ [`GET ${URL_JOIN}`]: () => [200, { running: false, title: null }] });
  localStorage.setItem(KEY, JSON.stringify({ token: 'old', name: 'Jana' }));
  openPage();
  await waitFor(() => expect(sockets).toHaveLength(1));
  lastSocket().active = false;
  await lastSocket().receive('connect_error', new Error('unauthorized'));
  expect(await screen.findByText('This poll is over.')).toBeInTheDocument();
  expect(localStorage.getItem(KEY)).toBeNull();
});
