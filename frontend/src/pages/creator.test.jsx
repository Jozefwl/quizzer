import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App.jsx';
import * as session from '../lib/session.js';
import { renderApp } from '../test/render.jsx';
import { fakeServer, fakeSession } from '../test/server.js';

const question = (changes = {}) => ({
  id: 'q1', type: 'single', title: 'Tabs or spaces?', imageUrl: '', answerSeconds: 20, resultSeconds: 8,
  options: [{ id: 'a', text: 'Tabs' }, { id: 'b', text: 'Spaces' }], ...changes,
});
const quizOf = (changes = {}) => ({
  uid: 'quiz1', title: 'My quiz', description: '', questions: [question()], isTemplate: false, share: false, shareUrl: null, revision: 1, ...changes,
});
const row = (changes = {}) => ({
  uid: 'quiz1', title: 'My quiz', description: '', isTemplate: false, share: false, updatedAt: '2026-12-26T10:00:00Z', questionCount: 1, runningGame: null, ...changes,
});

beforeEach(() => session.clear());
afterEach(() => vi.unstubAllGlobals());
const signIn = () => session.start(fakeSession());
const editor = (quiz = quizOf(), problems = [], routes = {}) => {
  signIn();
  const server = fakeServer({
    'GET /api/quizzes/quiz1': () => [200, { quiz, problems }],
    'PUT /api/quizzes/quiz1': ({ body }) => [200, { quiz: { ...quiz, ...body, revision: body.revision + 1 }, problems }],
    ...routes,
  });
  renderApp(<App />, { route: '/quiz/quiz1' });
  return server;
};

test('sign in leads to the list of quizzes', async () => {
  const server = fakeServer({ 'POST /api/auth/login': () => [200, fakeSession()], 'GET /api/quizzes': () => [200, { quizzes: [row()] }] });
  renderApp(<App />);
  await userEvent.type(await screen.findByLabelText('Username or e-mail'), 'jozef');
  await userEvent.type(screen.getByLabelText('Password'), 'secret password');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('My quiz')).toBeInTheDocument();
  expect(server.calls[0].body).toEqual({ login: 'jozef', password: 'secret password' });
});

test('the login page shows both previews and says what went wrong in the chosen language', async () => {
  fakeServer({ 'POST /api/auth/login': () => [401, { error: 'wrong_login' }] });
  renderApp(<App />);
  expect(await screen.findByAltText('The big screen with a question and its results')).toBeInTheDocument();
  expect(screen.getByAltText('The phone of a person who is voting')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Slovenčina' }));
  await userEvent.type(screen.getByLabelText('Meno alebo e-mail'), 'jozef');
  await userEvent.type(screen.getByLabelText('Heslo'), 'zle');
  await userEvent.click(screen.getByRole('button', { name: 'Prihlásiť sa' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Nesprávne meno alebo heslo.');
});

test('a new person can switch to registration', async () => {
  const server = fakeServer({ 'POST /api/auth/register': () => [201, fakeSession()], 'GET /api/quizzes': () => [200, { quizzes: [] }] });
  renderApp(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'New here? Create an account' }));
  await userEvent.type(screen.getByLabelText('Username'), 'jana');
  await userEvent.type(screen.getByLabelText('E-mail'), 'jana@example.test');
  await userEvent.type(screen.getByLabelText('Password'), 'long enough password');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText('No quiz yet.')).toBeInTheDocument();
  expect(server.calls[0].body).toEqual({ username: 'jana', email: 'jana@example.test', password: 'long enough password' });
});

test('templates are listed apart and the search narrows the list', async () => {
  signIn();
  fakeServer({ 'GET /api/quizzes': () => [200, { quizzes: [row(), row({ uid: 'quiz2', title: 'Kubernetes' }), row({ uid: 't1', title: 'Weekly form', isTemplate: true })] }] });
  renderApp(<App />);
  const templates = within(await screen.findByRole('region', { name: 'Templates' }));
  expect(templates.getByText('Weekly form')).toBeInTheDocument();
  await userEvent.type(screen.getByRole('searchbox'), 'kube');
  expect(screen.queryByText('My quiz')).not.toBeInTheDocument();
  expect(screen.getByText('Kubernetes')).toBeInTheDocument();
});

test('deleting a quiz asks first', async () => {
  signIn();
  const server = fakeServer({ 'GET /api/quizzes': () => [200, { quizzes: [row()] }], 'DELETE /api/quizzes/quiz1': () => [204] });
  renderApp(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  expect(server.count('DELETE', '/api/quizzes/quiz1')).toBe(0);
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText(/“My quiz” and all its results/)).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(server.count('DELETE', '/api/quizzes/quiz1')).toBe(1));
});

test('typing in the editor saves by itself', async () => {
  const server = editor();
  const title = await screen.findByLabelText('Quiz title');
  await userEvent.type(title, ' two');
  expect(server.count('PUT', '/api/quizzes/quiz1')).toBe(0);
  await waitFor(() => expect(server.count('PUT', '/api/quizzes/quiz1')).toBe(1), { timeout: 3000 });
  const { body } = server.calls.at(-1);
  expect(body).toMatchObject({ revision: 1, title: 'My quiz two' });
  expect(await screen.findByText('Saved')).toBeInTheDocument();
});

test('a new question offers four options, yes-no offers none', async () => {
  editor(quizOf({ questions: [] }));
  await userEvent.click(await screen.findByRole('button', { name: 'Add question' }));
  expect(screen.getAllByLabelText(/^Option \d$/)).toHaveLength(4);
  expect(screen.getByLabelText('Time to answer (s)')).toHaveValue(20);
  expect(screen.getByLabelText('Time for results (s)')).toHaveValue(8);
  expect(screen.queryByRole('button', { name: 'Add option' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: 'Yes or no' }));
  expect(screen.queryAllByLabelText(/^Option \d$/)).toHaveLength(0);
  await userEvent.click(screen.getByRole('radio', { name: 'More answers' }));
  expect(screen.getAllByLabelText(/^Option \d$/)).toHaveLength(4);
  expect(screen.getByRole('button', { name: 'Add option' })).toBeInTheDocument();
});

test('switching the type keeps the options already written', async () => {
  editor();
  await userEvent.click(await screen.findByRole('radio', { name: 'Yes or no' }));
  await userEvent.click(screen.getByRole('radio', { name: 'More answers' }));
  expect(screen.getByLabelText('Option 1')).toHaveValue('Tabs');
});

test('an unfinished quiz cannot start and says why', async () => {
  editor(quizOf(), [{ question: null, code: 'no_title' }, { question: 1, code: 'empty_option' }]);
  expect(await screen.findByRole('button', { name: 'Start' })).toBeDisabled();
  expect(screen.getByText('The quiz needs a title')).toBeInTheDocument();
  expect(screen.getByText('Question 1: an option is empty')).toBeInTheDocument();
});

test('only a full https link is shown as a picture', async () => {
  editor(quizOf({ questions: [question({ imageUrl: 'javascript:alert(1)' })] }));
  const field = await screen.findByLabelText('Image link (https)');
  expect(screen.queryByAltText('Preview of the image')).not.toBeInTheDocument();
  await userEvent.clear(field);
  await userEvent.type(field, 'https://example.com/a.png');
  expect(screen.getByAltText('Preview of the image')).toHaveAttribute('src', 'https://example.com/a.png');
});

test('a conflict lets the person keep either version', async () => {
  let refused = false;
  const server = editor(quizOf(), [], {
    'PUT /api/quizzes/quiz1': ({ body }) => {
      if (!refused) { refused = true; return [409, { error: 'revision_conflict', details: { quiz: quizOf({ title: 'Other window', revision: 7 }), problems: [] } }]; }
      return [200, { quiz: quizOf({ ...body, revision: 8 }), problems: [] }];
    },
  });
  await userEvent.type(await screen.findByLabelText('Quiz title'), '!');
  const dialog = within(await screen.findByRole('dialog', {}, { timeout: 3000 }));
  expect(dialog.getByRole('button', { name: 'Load the newer one' })).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Keep mine' }));
  await waitFor(() => expect(server.calls.at(-1).body).toMatchObject({ revision: 7, title: 'My quiz!' }), { timeout: 3000 });
});

test('import names the wrong question', async () => {
  signIn();
  fakeServer({
    'GET /api/quizzes': () => [200, { quizzes: [] }],
    'POST /api/quizzes/import': () => [400, { error: 'invalid_quiz', details: { problems: [{ question: 2, code: 'too_few_options' }] } }],
  });
  renderApp(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Import JSON' }));
  const field = screen.getByLabelText('JSON');
  await userEvent.click(field);
  await userEvent.paste('{oops');
  await userEvent.click(screen.getByRole('button', { name: 'Create quiz' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('This is not valid JSON.');
  await userEvent.click(screen.getByRole('button', { name: 'Insert an example' }));
  await userEvent.click(screen.getByRole('button', { name: 'Create quiz' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Question 2: add at least 2 options'));
});

test('sharing shows a link that can be copied', async () => {
  const user = userEvent.setup(); // brings a fake clipboard
  const shareUrl = 'https://quizzer.waldhauser.sk/s/abc';
  editor(quizOf(), [], { 'PUT /api/quizzes/quiz1/share': ({ body }) => [200, { share: body.share, shareUrl: body.share ? shareUrl : null }] });
  await user.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = within(screen.getByRole('dialog'));
  await user.click(dialog.getByRole('switch', { name: 'Sharing is off' }));
  expect(await dialog.findByLabelText('Link')).toHaveValue(shareUrl);
  await user.click(dialog.getByRole('button', { name: 'Copy' }));
  expect(await dialog.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  expect(await navigator.clipboard.readText()).toBe(shareUrl);
});

test('a shared quiz is readable without an account', async () => {
  fakeServer({ 'GET /api/shared/abc': () => [200, { quiz: { title: 'Open quiz', description: 'For all', questions: [question(), question({ id: 'q2', type: 'yesno', title: 'Sure?', options: [{ id: 'yes', text: '' }, { id: 'no', text: '' }] })] } }] });
  renderApp(<App />, { route: '/shared/abc' });
  expect(await screen.findByRole('heading', { name: 'Open quiz' })).toBeInTheDocument();
  expect(screen.getByText('Tabs')).toBeInTheDocument();
  expect(screen.getByText('Yes')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in to copy this quiz' })).toBeInTheDocument();
});

test('an expired link explains itself', async () => {
  fakeServer({ 'GET /api/shared/gone': () => [404, { error: 'not_found' }] });
  renderApp(<App />, { route: '/shared/gone' });
  expect(await screen.findByText('This link has expired.')).toBeInTheDocument();
});

test('leaving with a broken network keeps the text for the next visit', async () => {
  let online = false;
  const saved = (body) => [200, { quiz: quizOf({ ...body, revision: 2 }), problems: [] }];
  const server = editor(quizOf(), [], {
    'GET /api/quizzes': () => [200, { quizzes: [row()] }],
    'PUT /api/quizzes/quiz1': ({ body }) => { if (!online) throw new TypeError('offline'); return saved(body); },
  });
  await userEvent.type(await screen.findByLabelText('Quiz title'), ' two');
  await userEvent.click(screen.getByRole('link', { name: 'All quizzes' }));
  expect(await screen.findByText(/Not saved yet/)).toBeInTheDocument();
  online = true;
  await userEvent.click(screen.getByRole('link', { name: /My quiz/ }));
  expect(await screen.findByLabelText('Quiz title')).toHaveValue('My quiz two');
  await waitFor(() => expect(server.calls.at(-1).body).toMatchObject({ revision: 1, title: 'My quiz two' }), { timeout: 3000 });
  await screen.findByText('Saved');
  expect(localStorage.getItem('quizzer-draft-quiz1')).toBeNull();
});

test('a kept text asks when the quiz has changed in the meantime', async () => {
  localStorage.setItem('quizzer-draft-quiz1', JSON.stringify({ revision: 1, title: 'Mine', description: '', questions: [question()] }));
  editor(quizOf({ title: 'Newer', revision: 5 }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(screen.getByLabelText('Quiz title')).toHaveValue('Mine');
  await userEvent.click(dialog.getByRole('button', { name: 'Load the newer one' }));
  expect(screen.getByLabelText('Quiz title')).toHaveValue('Newer');
  expect(localStorage.getItem('quizzer-draft-quiz1')).toBeNull();
});

test('a save whose reply got lost is not a conflict', async () => {
  localStorage.setItem('quizzer-draft-quiz1', JSON.stringify({ revision: 1, title: 'Mine', description: '', questions: [question()] }));
  editor(quizOf({ title: 'Mine', revision: 2 }));
  expect(await screen.findByLabelText('Quiz title')).toHaveValue('Mine');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(localStorage.getItem('quizzer-draft-quiz1')).toBeNull();
});

test('the list waits for the last save, so it shows the new title', async () => {
  let title = 'My quiz';
  editor(quizOf(), [], {
    'GET /api/quizzes': () => [200, { quizzes: [row({ title })] }],
    'PUT /api/quizzes/quiz1': async ({ body }) => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      title = body.title;
      return [200, { quiz: quizOf({ ...body, revision: 2 }), problems: [] }];
    },
  });
  await userEvent.type(await screen.findByLabelText('Quiz title'), ' two');
  await userEvent.click(screen.getByRole('link', { name: 'All quizzes' }));
  expect(await screen.findByText('My quiz two')).toBeInTheDocument();
  expect(screen.queryByText(/Not saved yet/)).not.toBeInTheDocument();
});
