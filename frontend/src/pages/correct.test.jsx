import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App.jsx';
import { sameContent } from '../lib/drafts.js';
import * as session from '../lib/session.js';
import { lastSocket, sockets, stateOf } from '../test/fakeSocket.js';
import { renderApp } from '../test/render.jsx';
import { fakeServer, fakeSession } from '../test/server.js';

vi.mock('socket.io-client', () => import('../test/fakeSocket.js'));
beforeEach(() => { sockets.length = 0; session.clear(); });
afterEach(() => vi.unstubAllGlobals());

const QUESTION = {
  id: 'q1', type: 'correct', title: '2 + 2?', imageUrl: '', answerSeconds: 15, resultSeconds: 8,
  options: [{ id: 'a', text: '3' }, { id: 'b', text: '4' }],
};
const RESULTS = { answered: 4, correctId: 'b', options: [{ id: 'a', count: 1, percent: 25 }, { id: 'b', count: 3, percent: 75 }] };

async function openEditor(question) {
  session.start(fakeSession());
  const quiz = { uid: 'quiz1', title: 'My quiz', description: '', questions: [question], isTemplate: false, share: false, shareUrl: null, revision: 1 };
  const problemsOf = ([q]) => (q.type === 'correct' && !q.options.some((o) => o.id === q.correctId) ? [{ question: 1, code: 'no_correct_option' }] : []);
  const server = fakeServer({
    'GET /api/quizzes/quiz1': () => [200, { quiz, problems: problemsOf(quiz.questions) }],
    'PUT /api/quizzes/quiz1': ({ body }) => [200, { quiz: { ...quiz, ...body, revision: body.revision + 1 }, problems: problemsOf(body.questions) }],
  });
  renderApp(<App />, { route: '/quiz/quiz1' });
  await screen.findByLabelText('Quiz title');
  return server;
}

test('one answer can have up to 12 options', async () => {
  await openEditor({ ...QUESTION, type: 'single', correctId: '' });
  for (let i = 0; i < 10; i++) await userEvent.click(screen.getByRole('button', { name: 'Add option' }));
  expect(screen.getAllByLabelText(/^Option \d+$/)).toHaveLength(12);
  expect(screen.queryByRole('button', { name: 'Add option' })).not.toBeInTheDocument();
});

test('the author marks the right answer and it is saved', async () => {
  const server = await openEditor({ ...QUESTION, type: 'single', correctId: '' });
  expect(screen.queryByRole('radio', { name: 'Option 2 is right' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: 'Right answer' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Option 2 is right' }));
  expect(screen.getByRole('radio', { name: 'Option 2 is right' })).toBeChecked();
  await waitFor(() => expect(server.calls.at(-1).body?.questions[0]).toMatchObject({ type: 'correct', correctId: 'b' }), { timeout: 3000 });
});

test('Start without a right answer leads to the marks', async () => {
  await openEditor({ ...QUESTION, correctId: '' });
  await userEvent.click(screen.getByRole('button', { name: 'Start' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Option 1 is right' })).toHaveFocus());
  expect(within(screen.getByRole('region', { name: 'Question 1' })).getByRole('alert')).toHaveTextContent('mark the right answer');
});

test('a changed right answer counts as a change of the quiz', () => {
  const quiz = (correctId) => ({ title: 'T', description: '', questions: [{ ...QUESTION, correctId }] });
  expect(sameContent(quiz('a'), quiz('a'))).toBe(true);
  expect(sameContent(quiz('a'), quiz('b'))).toBe(false);
});

async function openPhone(yourAnswer) {
  fakeServer({});
  localStorage.setItem('quizzer-player-ABCD2345', JSON.stringify({ token: 'ticket', name: 'Jana' }));
  renderApp(<App />, { route: '/play/ABCD2345' });
  await waitFor(() => expect(sockets).toHaveLength(1));
  await lastSocket().open(stateOf('question', { question: QUESTION, yourAnswer }));
  expect(screen.queryByText(/^Right|^Wrong/)).not.toBeInTheDocument();
  await lastSocket().receive('game:state', stateOf('result', { question: QUESTION, results: RESULTS, yourAnswer }));
}

test('the phone says that the answer was right', async () => {
  await openPhone(['b']);
  expect(screen.getByText('Right!')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')[1]).toHaveTextContent(/Right answer/);
  expect(screen.getAllByRole('listitem')[0]).not.toHaveTextContent('Right answer');
});

test('the phone says that the answer was wrong and which one was right', async () => {
  await openPhone(['a']);
  expect(screen.getByText('Wrong.')).toBeInTheDocument();
  expect(screen.getByText('The right answer is B: 4')).toBeInTheDocument();
});

test('who did not answer is told the right answer, not that they were wrong', async () => {
  await openPhone(null);
  expect(screen.queryByText('Wrong.')).not.toBeInTheDocument();
  expect(screen.getByText("You didn't answer.")).toBeInTheDocument();
  expect(screen.getByText('The right answer is B: 4')).toBeInTheDocument();
});

test('an ordinary poll says nothing about right or wrong', async () => {
  fakeServer({});
  localStorage.setItem('quizzer-player-ABCD2345', JSON.stringify({ token: 'ticket', name: 'Jana' }));
  renderApp(<App />, { route: '/play/ABCD2345' });
  await waitFor(() => expect(sockets).toHaveLength(1));
  await lastSocket().open(stateOf('result', { yourAnswer: ['a'] }));
  expect(document.body).not.toHaveTextContent(/Right|Wrong/);
});

test('the big screen and the final overview mark the right answer', async () => {
  session.start(fakeSession());
  renderApp(<App />, { route: '/host/g1' });
  await waitFor(() => expect(sockets).toHaveLength(1));
  const host = { joinCode: 'ABCD2345', players: [], overview: null };
  await lastSocket().open(stateOf('question', { ...host, question: QUESTION }));
  expect(document.body).not.toHaveTextContent('Right answer');
  await lastSocket().receive('game:state', stateOf('result', { ...host, question: QUESTION, results: RESULTS }));
  expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Right answer');
  const overview = [{ question: { ...QUESTION, correctId: 'b' }, answered: 4, options: RESULTS.options.map((o) => ({ ...o, names: [] })) }];
  await lastSocket().receive('game:state', stateOf('finished', { ...host, overview }));
  expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Right answer');
});
