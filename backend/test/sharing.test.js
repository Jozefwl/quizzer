import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, registerUser, createQuiz, SAMPLE } from './helpers.js';

let app, owner, reader;
before(async () => {
  app = await startTestApp();
  [owner, reader] = [await registerUser(app, { username: 'owner-name' }), await registerUser(app)];
});
after(() => app.close());

const share = (quiz, on, user = owner) => app.request('PUT', `/api/quizzes/${quiz.uid}/share`, { token: user.token, body: { share: on } });
const idOf = (res) => res.body.shareUrl.split('/').at(-1);

test('the link lives only while sharing is on', async () => {
  const quiz = await createQuiz(app, owner);
  const first = await share(quiz, true);
  assert.match(first.body.shareUrl, /^https:\/\/quizzer\.test\/s\/[\w-]{16}$/);
  assert.equal((await share(quiz, true)).body.shareUrl, first.body.shareUrl, 'switching on twice keeps the link');
  assert.equal((await app.request('GET', `/api/shared/${idOf(first)}`)).status, 200);

  assert.deepEqual((await share(quiz, false)).body, { share: false, shareUrl: null });
  assert.equal((await app.request('GET', `/api/shared/${idOf(first)}`)).status, 404);
  assert.equal((await app.request('GET', `/s/${idOf(first)}`)).status, 404);
  assert.notEqual((await share(quiz, true)).body.shareUrl, first.body.shareUrl);
});

test('only the owner can share', async () => {
  assert.equal((await share(await createQuiz(app, owner), true, reader)).status, 404);
});

test('a shared quiz shows questions and nothing about the owner', async () => {
  const quiz = await createQuiz(app, owner);
  const res = await app.request('GET', `/api/shared/${idOf(await share(quiz, true))}`);
  assert.deepEqual(Object.keys(res.body.quiz).sort(), ['description', 'questions', 'title']);
  assert.equal(res.body.quiz.questions.length, 2);
  assert.ok(!res.text.includes('owner-name'));
});

test('the social preview is escaped HTML with Open Graph tags', async () => {
  const quiz = await createQuiz(app, owner, { ...SAMPLE, title: '"><script>alert(1)</script>', description: "It's <b>fun</b> & free" });
  const id = idOf(await share(quiz, true));
  const res = await app.request('GET', `/s/${id}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.ok(!res.text.includes('<script'));
  assert.ok(res.text.includes('<meta property="og:title" content="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;">'));
  assert.ok(res.text.includes('content="It&#39;s &lt;b&gt;fun&lt;/b&gt; &amp; free"'));
  assert.ok(res.text.includes('<meta property="og:image" content="https://quizzer.test/og.png">'));
  assert.ok(res.text.includes(`<meta property="og:url" content="https://quizzer.test/s/${id}">`));
  assert.ok(res.text.includes(`url=/shared/${id}`));
  assert.ok(res.text.includes('<link rel="icon" href="/favicon.svg"'));
});

test('a signed-in reader can copy a shared quiz', async () => {
  const id = idOf(await share(await createQuiz(app, owner), true));
  assert.equal((await app.request('POST', `/api/shared/${id}/copy`)).status, 401);
  const res = await app.request('POST', `/api/shared/${id}/copy`, { token: reader.token });
  assert.equal(res.status, 201);
  assert.equal(res.body.quiz.share, false);
  assert.equal((await app.request('GET', `/api/quizzes/${res.body.quiz.uid}`, { token: reader.token })).status, 200);
});
