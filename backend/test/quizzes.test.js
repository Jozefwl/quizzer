import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser } from './helpers.js';

let app, anna, boris;
before(async () => {
  app = await startTestApp();
  anna = await registerUser(app);
  boris = await registerUser(app);
});
after(() => app.close());

const as = (user) => (method, path, body) => app.request(method, `/api/quizzes${path}`, { token: user.token, body });
const example = {
  title: 'Kubernetes', description: 'Warm up',
  questions: [
    { type: 'single', title: 'Experience?', imageUrl: 'https://example.com/a.png', options: ['None', 'Some'], answerSeconds: 30, resultSeconds: 5 },
    { type: 'yesno', title: 'Docker?', imageUrl: '', answerSeconds: 20, resultSeconds: 8 },
  ],
};
const importExample = async (user) => (await as(user)('POST', '/import', example)).body.quiz;

test('everything needs a signed-in user', async () => {
  assert.equal((await app.request('GET', '/api/quizzes')).status, 401);
});

test('each user sees only their own quizzes', async () => {
  const mine = await importExample(anna);
  const list = await as(anna)('GET', '');
  assert.ok(list.body.quizzes.some((q) => q.uid === mine.uid && q.questionCount === 2));
  assert.deepEqual((await as(boris)('GET', '')).body.quizzes, []);
});

test("somebody else's quiz looks like it does not exist", async () => {
  const { uid } = await importExample(anna);
  const other = as(boris);
  const save = { revision: 1, title: 'Hacked', description: '', questions: [] };
  const results = await Promise.all([
    other('GET', `/${uid}`), other('PUT', `/${uid}`, save), other('DELETE', `/${uid}`),
    other('GET', `/${uid}/export`), other('POST', `/${uid}/duplicate`, { asTemplate: false }),
    other('POST', '', { templateUid: uid }),
  ]);
  assert.deepEqual(results.map((r) => r.status), [404, 404, 404, 404, 404, 404]);
  assert.equal((await as(anna)('GET', `/${uid}`)).body.quiz.title, 'Kubernetes');
});

test('an unfinished quiz can be saved and says what is missing', async () => {
  const { quiz } = (await as(anna)('POST', '', { title: 'Draft' })).body;
  const saved = await as(anna)('PUT', `/${quiz.uid}`, {
    revision: quiz.revision, title: 'Draft ', description: '',
    questions: [{ id: 'q1', type: 'single', title: '', imageUrl: 'htt', options: [{ id: 'a', text: '' }], answerSeconds: null, resultSeconds: 8 }],
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.quiz.revision, quiz.revision + 1);
  assert.equal(saved.body.quiz.title, 'Draft ', 'text is kept exactly, or typing would jump');
  assert.ok(saved.body.problems.length > 0);
});

test('saving over a newer version is refused and returns that version', async () => {
  const quiz = await importExample(anna);
  const body = (title) => ({ revision: quiz.revision, title, description: '', questions: quiz.questions });
  assert.equal((await as(anna)('PUT', `/${quiz.uid}`, body('First'))).status, 200);
  const late = await as(anna)('PUT', `/${quiz.uid}`, body('Second'));
  assert.equal(late.status, 409);
  assert.equal(late.body.error, 'revision_conflict');
  assert.equal(late.body.details.quiz.title, 'First');
});

test('a save cannot change the owner, sharing or template flag', async () => {
  const quiz = await importExample(anna);
  const res = await as(anna)('PUT', `/${quiz.uid}`, {
    revision: quiz.revision, title: 'T', description: '', questions: [], share: true, isTemplate: true, ownerId: boris.user.uid,
  });
  assert.equal(res.body.quiz.share, false);
  assert.equal(res.body.quiz.isTemplate, false);
  assert.equal((await as(anna)('GET', `/${quiz.uid}`)).status, 200);
});

test('two questions with the same id are refused', async () => {
  const quiz = await importExample(anna);
  const questions = [quiz.questions[0], quiz.questions[0]];
  const res = await as(anna)('PUT', `/${quiz.uid}`, { revision: quiz.revision, title: 'T', description: '', questions });
  assert.equal(res.status, 400);
});

test('export and import give the same quiz', async () => {
  const quiz = await importExample(anna);
  const exported = await as(anna)('GET', `/${quiz.uid}/export`);
  assert.match(exported.headers.get('content-disposition'), /attachment/);
  assert.deepEqual(exported.body, example);
});

test('a template gives birth to ordinary quizzes', async () => {
  const quiz = await importExample(anna);
  const template = (await as(anna)('POST', `/${quiz.uid}/duplicate`, { asTemplate: true })).body.quiz;
  assert.equal(template.isTemplate, true);
  const fresh = await as(anna)('POST', '', { templateUid: template.uid });
  assert.equal(fresh.status, 201);
  assert.equal(fresh.body.quiz.isTemplate, false);
  assert.notEqual(fresh.body.quiz.uid, template.uid);
  assert.deepEqual(fresh.body.quiz.questions, quiz.questions);
});

test('a deleted quiz is gone', async () => {
  const quiz = await importExample(anna);
  assert.equal((await as(anna)('DELETE', `/${quiz.uid}`)).status, 204);
  assert.equal((await as(anna)('GET', `/${quiz.uid}`)).status, 404);
});
