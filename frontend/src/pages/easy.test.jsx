import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App.jsx';
import * as session from '../lib/session.js';
import { renderApp } from '../test/render.jsx';
import { fakeServer, fakeSession } from '../test/server.js';

const question = (id, title, options = ['A', 'B']) => ({
  id, type: 'single', title, imageUrl: '', answerSeconds: 15, resultSeconds: 8, options: options.map((text, i) => ({ id: `${id}${i}`, text })),
});
const quizOf = (questions) => ({ uid: 'quiz1', title: 'My quiz', description: '', questions, isTemplate: false, share: false, shareUrl: null, revision: 1 });
const row = { uid: 'quiz1', title: 'My quiz', description: '', isTemplate: false, share: false, updatedAt: '2026-12-26T10:00:00Z', questionCount: 1, runningGame: null };
const problemsOf = (questions) => questions.flatMap((q, i) => (q.title ? [] : [{ question: i + 1, code: 'no_question_title' }]));

beforeEach(() => session.clear());
afterEach(() => vi.unstubAllGlobals());

function open(route, questions, routes = {}) {
  session.start(fakeSession());
  const server = fakeServer({
    'GET /api/quizzes/quiz1': () => [200, { quiz: quizOf(questions), problems: problemsOf(questions) }],
    'PUT /api/quizzes/quiz1': ({ body }) => [200, { quiz: { ...quizOf(body.questions), revision: body.revision + 1 }, problems: problemsOf(body.questions) }],
    ...routes,
  });
  renderApp(<App />, { route });
  return server;
}

test('the password can be shown and hidden', async () => {
  fakeServer({});
  renderApp(<App />, { route: '/' });
  const password = await screen.findByLabelText('Password');
  expect(password).toHaveAttribute('type', 'password');
  await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password).toHaveAttribute('type', 'password');
});

test('the list says it is loading, not that it is empty', async () => {
  let answer;
  open('/', [], { 'GET /api/quizzes': () => new Promise((resolve) => { answer = () => resolve([200, { quizzes: [] }]); }) });
  expect(await screen.findByText('Loading…')).toBeInTheDocument();
  expect(screen.queryByText('No quizzes yet.')).not.toBeInTheDocument();
  await waitFor(() => expect(answer).toBeDefined());
  answer();
  expect(await screen.findByText('No quizzes yet.')).toBeInTheDocument();
  expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
});

test('a new person can begin with an example', async () => {
  const server = open('/', [question('q1', 'From the example')], {
    'GET /api/quizzes': () => [200, { quizzes: [] }],
    'POST /api/quizzes/import': () => [201, { quiz: quizOf([]), problems: [] }],
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Try an example' }));
  expect(await screen.findByLabelText('Quiz title')).toBeInTheDocument();
  const { body } = server.calls.find((call) => call.url === '/api/quizzes/import');
  expect(body.questions.map((q) => q.type)).toEqual(['single', 'yesno', 'multiple']);
});

test('less used actions are in a menu that closes by Escape and by a click elsewhere', async () => {
  open('/', [], { 'GET /api/quizzes': () => [200, { quizzes: [row] }] });
  const opener = await screen.findByRole('button', { name: 'More for My quiz' });
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  await userEvent.click(opener);
  expect(opener).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
  await userEvent.click(opener);
  await userEvent.click(screen.getByRole('heading', { name: 'Your quizzes' }));
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
});

test('Start on an unfinished quiz leads to the first mistake', async () => {
  const server = open('/quiz/quiz1', [question('q1', 'Fine'), question('q2', '')]);
  const start = await screen.findByRole('button', { name: 'Start' });
  const second = screen.getByRole('region', { name: 'Question 2' });
  expect(within(second).queryByRole('alert')).not.toBeInTheDocument();
  await userEvent.click(start);
  await waitFor(() => expect(within(second).getByLabelText('Question')).toHaveFocus());
  expect(within(second).getByRole('alert')).toHaveTextContent('write the question');
  expect(server.count('POST', '/api/quizzes/quiz1/games')).toBe(0);
});

test('a mistake in the summary is a way to its place', async () => {
  open('/quiz/quiz1', [question('q1', 'Fine'), question('q2', '')]);
  await userEvent.click(await screen.findByRole('button', { name: 'Question 2: write the question' }));
  expect(within(screen.getByRole('region', { name: 'Question 2' })).getByLabelText('Question')).toHaveFocus();
});

test('Start in the list opens the editor when something is missing', async () => {
  const questions = [question('q1', '')];
  open('/', questions, {
    'GET /api/quizzes': () => [200, { quizzes: [row] }],
    'POST /api/quizzes/quiz1/games': () => [400, { error: 'quiz_not_ready', details: { problems: problemsOf(questions) } }],
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
  await waitFor(() => expect(screen.getByLabelText('Question')).toHaveFocus());
});

test('a deleted question can be brought back to its place', async () => {
  const server = open('/quiz/quiz1', [question('q1', 'One'), question('q2', 'Two'), question('q3', 'Three')]);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete question 2' }));
  expect(screen.getAllByLabelText('Question').map((field) => field.value)).toEqual(['One', 'Three']);
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getAllByLabelText('Question').map((field) => field.value)).toEqual(['One', 'Two', 'Three']);
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  await waitFor(() => expect(server.calls.at(-1).body?.questions).toHaveLength(3), { timeout: 3000 });
});

test('the image field appears only when somebody wants it', async () => {
  open('/quiz/quiz1', [question('q1', 'One')]);
  const add = await screen.findByRole('button', { name: 'Add image' });
  expect(screen.queryByLabelText('Image link (https)')).not.toBeInTheDocument();
  await userEvent.click(add);
  expect(screen.getByLabelText('Image link (https)')).toHaveFocus();
});

test('Start right after a change already knows about the new mistake', async () => {
  const server = open('/quiz/quiz1', [question('q1', 'X')]);
  const title = await screen.findByLabelText('Question');
  await userEvent.clear(title);
  await userEvent.click(screen.getByRole('button', { name: 'Start' }));
  await waitFor(() => expect(title).toHaveFocus());
  expect(server.count('POST', '/api/quizzes/quiz1/games')).toBe(0);
});
