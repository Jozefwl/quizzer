import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App.jsx';
import * as session from '../lib/session.js';
import { renderApp } from '../test/render.jsx';
import { fakeServer, fakeSession } from '../test/server.js';

const make = (id, type, title, options = ['A', 'B']) => ({
  id, type, title, imageUrl: '', answerSeconds: 15, resultSeconds: 8,
  options: type === 'yesno' ? [{ id: 'yes', text: '' }, { id: 'no', text: '' }] : options.map((text, i) => ({ id: `${id}${i}`, text })),
});
const QUESTIONS = [
  make('q1', 'single', 'Kto má najlepšiu voňavku?'),
  make('q2', 'yesno', 'Ford je dobrá značka'),
  make('q3', 'multiple', 'Čo piješ?', ['Kofola', 'Slivovica']),
  make('q4', 'single', ''),
];
const problemsOf = (questions) => questions.flatMap((q, i) => (q.title ? [] : [{ question: i + 1, code: 'no_question_title' }]));

beforeEach(() => session.clear());
afterEach(() => vi.unstubAllGlobals());

async function open(questions = QUESTIONS) {
  session.start(fakeSession());
  const quiz = { uid: 'quiz1', title: 'My quiz', description: '', questions, isTemplate: false, share: false, shareUrl: null, revision: 1 };
  const server = fakeServer({
    'GET /api/quizzes/quiz1': () => [200, { quiz, problems: problemsOf(questions) }],
    'PUT /api/quizzes/quiz1': ({ body }) => [200, { quiz: { ...quiz, ...body, revision: body.revision + 1 }, problems: problemsOf(body.questions) }],
  });
  renderApp(<App />, { route: '/quiz/quiz1' });
  await screen.findByLabelText('Quiz title');
  return server;
}
const numbers = () => screen.queryAllByRole('region', { name: /^Question \d+$/ }).map((region) => Number(region.getAttribute('aria-label').split(' ')[1]));
const search = (text) => userEvent.type(screen.getByRole('searchbox', { name: 'Search questions' }), text);

test('search looks into questions and options and does not mind accents', async () => {
  await open();
  await search('NAJLEPSIU vonavku');
  expect(numbers()).toEqual([1]);
  expect(screen.getByText('Showing 1 of 4')).toBeInTheDocument();
  await userEvent.clear(screen.getByRole('searchbox'));
  expect(numbers()).toEqual([1, 2, 3, 4]);
  await search('slivov');
  expect(numbers()).toEqual([3]);
});

test('filters by type and by mistakes show how many there are and work together with search', async () => {
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Yes or no 1' }));
  expect(numbers()).toEqual([2]);
  expect(screen.getByRole('button', { name: 'Yes or no 1' })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('button', { name: 'To fix 1' }));
  expect(numbers()).toEqual([4]);
  await userEvent.click(screen.getByRole('button', { name: 'One answer 2' }));
  await search('kto');
  expect(numbers()).toEqual([1]);
});

test('nothing found offers a way back', async () => {
  await open();
  await search('xyz');
  expect(numbers()).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
  expect(numbers()).toEqual([1, 2, 3, 4]);
  expect(screen.getByRole('searchbox')).toHaveValue('');
});

test('a question does not vanish while somebody rewrites it', async () => {
  const server = await open();
  await search('ford');
  const title = screen.getByLabelText('Question');
  await userEvent.clear(title);
  await userEvent.type(title, 'Opel');
  expect(numbers()).toEqual([2]);
  await waitFor(() => expect(server.calls.at(-1).body?.questions?.map((q) => q.title)).toEqual(['Kto má najlepšiu voňavku?', 'Opel', 'Čo piješ?', '']), { timeout: 3000 });
});

test('moving is off while filtered, because the neighbours are hidden', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Move question 2 up' })).toBeInTheDocument();
  await search('ford');
  expect(screen.queryByRole('button', { name: 'Move question 2 up' })).not.toBeInTheDocument();
});

test('a deleted question comes back even when filtered', async () => {
  await open();
  await search('ford');
  await userEvent.click(screen.getByRole('button', { name: 'Delete question 2' }));
  expect(numbers()).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(numbers()).toEqual([2]);
});

test('a new question and a mistake are never hidden by the filter', async () => {
  await open();
  await search('ford');
  await userEvent.click(screen.getByRole('button', { name: 'Question 4: write the question' }));
  await waitFor(() => expect(within(screen.getByRole('region', { name: 'Question 4' })).getByLabelText('Question')).toHaveFocus());
  await search('ford');
  await userEvent.click(screen.getByRole('button', { name: 'Add question' }));
  await waitFor(() => expect(within(screen.getByRole('region', { name: 'Question 5' })).getByLabelText('Question')).toHaveFocus());
  await search('ford');
  await userEvent.click(screen.getByRole('button', { name: 'Start' }));
  await waitFor(() => expect(within(screen.getByRole('region', { name: 'Question 4' })).getByLabelText('Question')).toHaveFocus());
});

test('one question needs no search', async () => {
  await open([QUESTIONS[0]]);
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
});
