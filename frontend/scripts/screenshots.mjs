/*
 * Plays one whole game in a real browser, checks it, and makes the pictures for the login page.
 *
 *   1. npm run dev in backend/ and in frontend/
 *   2. npm run screenshots              (add a folder name to also keep a picture of every step)
 *
 * Uses the Edge or Chrome installed on this computer, so nothing is downloaded.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { io } from 'socket.io-client';

const APP = process.env.APP_URL ?? 'http://localhost:5173';
const PREVIEW = path.join(import.meta.dirname, '..', 'public', 'preview');
const steps = process.argv[2];
if (steps) fs.mkdirSync(steps, { recursive: true });

const QUIZ = {
  title: 'Kubernetes course',
  description: 'A quick poll before we start',
  questions: [
    { type: 'single', title: 'Which topic should we start with?', options: ['Pods and deployments', 'Networking', 'Storage', 'I came for the coffee'], answerSeconds: 60, resultSeconds: 60 },
    { type: 'yesno', title: 'Have you used Docker before?', answerSeconds: 6, resultSeconds: 3 },
    { type: 'correct', title: 'What does a Service do?', options: ['Builds images', 'Gives pods one address', 'Stores passwords', 'Draws charts', 'Makes coffee'], correct: 2, answerSeconds: 60, resultSeconds: 60 },
    { type: 'multiple', title: 'What do you want to take home?', imageUrl: 'https://quizzer.invalid/picture.png', options: ['A working cluster', 'Notes', 'New friends'], answerSeconds: 60, resultSeconds: 3 },
  ],
};
const CROWD = ['Adam', 'Beáta', 'Cyril', 'Dana', 'Emil', 'Filip', 'Gréta', 'Hana', 'Igor', 'Júlia'];
const PICKS = [0, 0, 0, 0, 1, 1, 1, 2, 3, 0];

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome') });
const problems = [];

async function open(viewport, options = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', colorScheme: 'light', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  // The picture in the sample quiz does not exist on purpose, its failed load is fine.
  page.on('console', (message) => { if (message.type() === 'error' && !message.location().url.includes('quizzer.invalid')) problems.push(`console: ${message.text()} ${message.location().url}`); });
  return page;
}
let number = 0;
async function shot(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) problems.push(`${name}: page is ${overflow}px too wide`);
  if (steps) await page.screenshot({ path: path.join(steps, `${String(++number).padStart(2, '0')}-${name}.png`) });
}
const theme = (page, value) => page.evaluate((next) => { document.documentElement.dataset.theme = next; }, value);

/** Playwright writes only PNG and JPEG, so the browser itself makes the smaller WebP. */
async function savePreview(page, name) {
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  fs.writeFileSync(path.join(PREVIEW, `${name}.webp`), Buffer.from(webp, 'base64'));
}

try {
  // ---- the creator makes an account and a quiz ----
  const host = await open({ width: 1280, height: 800 });
  await host.goto(APP);
  await shot(host, 'login-light');
  await theme(host, 'dark'); await shot(host, 'login-dark'); await theme(host, 'light');
  await host.getByRole('button', { name: 'New here? Create an account' }).click();
  const name = `demo${Date.now().toString(36)}`;
  await host.getByLabel('Username').fill(name);
  await host.getByLabel('E-mail').fill(`${name}@example.test`);
  await host.getByLabel('Password', { exact: true }).fill('a long demo password');
  await shot(host, 'register');
  await host.getByRole('button', { name: 'Create account' }).click();
  await host.getByText('No quizzes yet.').waitFor();
  await shot(host, 'empty-list');
  await host.getByRole('button', { name: 'Import JSON' }).click();
  await host.getByLabel('JSON', { exact: true }).fill(JSON.stringify(QUIZ, null, 2));
  await shot(host, 'import');
  await host.getByRole('button', { name: 'Create quiz' }).click();

  // ---- editing saves by itself and survives a reload ----
  await host.getByLabel('Description').fill('A quick poll before we start!');
  await host.getByRole('status').getByText('Saved').waitFor();
  await host.reload();
  assert.equal(await host.getByLabel('Description').inputValue(), 'A quick poll before we start!');
  await shot(host, 'editor-light');
  await theme(host, 'dark'); await shot(host, 'editor-dark'); await theme(host, 'light');
  await host.getByRole('button', { name: 'Share' }).click();
  await host.getByRole('switch').click();
  const shareUrl = await host.getByRole('dialog').getByRole('textbox').inputValue();
  await shot(host, 'share');
  await host.getByRole('button', { name: 'Close', exact: true }).click();

  const reader = await open({ width: 375, height: 812 });
  await reader.goto(shareUrl);
  await reader.getByRole('heading', { name: QUIZ.title }).waitFor();
  assert.match(reader.url(), /\/shared\//);
  await shot(reader, 'shared-phone');

  // ---- lobby ----
  await host.getByRole('button', { name: 'Start', exact: true }).click();
  const joinUrl = await host.getByRole('img', { name: /QR code/ }).getAttribute('data-url');
  const phoneSize = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  const jana = await open(phoneSize.viewport, phoneSize);
  await jana.goto(joinUrl);
  await jana.getByLabel('Your name').fill('Jana');
  await shot(jana, 'phone-name');
  await jana.getByRole('button', { name: 'Join' }).click();
  await jana.getByText("You're in, Jana.").waitFor();
  await shot(jana, 'phone-wait');

  const crowd = await Promise.all(CROWD.map(async (person) => {
    const response = await fetch(joinUrl.replace('/play/', '/api/join/'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: person }) });
    const socket = io(APP, { auth: { role: 'player', token: (await response.json()).playerToken }, transports: ['websocket'] });
    await new Promise((resolve) => socket.once('game:state', resolve));
    return socket;
  }));
  await host.getByText('Joined: 11').waitFor();
  await shot(host, 'lobby-light');
  await theme(host, 'dark'); await shot(host, 'lobby-dark'); await theme(host, 'light');

  // ---- first question: vote, change it, reload the phone ----
  const asked = crowd.map((socket) => new Promise((resolve) => socket.once('game:state', resolve)));
  await host.getByRole('button', { name: 'Begin' }).click();
  await jana.getByRole('button', { name: /Networking/ }).click();
  await jana.getByText('Got your answer. You can still change it.').waitFor();
  await jana.getByRole('button', { name: /Pods/ }).click();
  await jana.getByText('Answer changed.').waitFor();
  await savePreview(jana, 'phone');
  await shot(jana, 'phone-question');
  await jana.reload();
  await jana.locator('[aria-pressed=true]', { hasText: 'Pods' }).waitFor();
  const { question } = (await Promise.all(asked))[0];
  await Promise.all(crowd.map((socket, i) => socket.emitWithAck('answer:submit', { questionId: question.id, optionIds: [question.options[PICKS[i]].id] })));
  await host.getByText('11 of 11 answered').waitFor();
  assert.ok(!(await host.locator('body').innerText()).includes('%'), 'no percentages while voting');
  await shot(host, 'question-light');
  await theme(host, 'dark'); await shot(host, 'question-dark'); await theme(host, 'light');

  await host.getByRole('button', { name: 'Close voting' }).click();
  await host.getByText('55 %').waitFor(); // 6 of 11
  await savePreview(host, 'desktop-light');
  await shot(host, 'result-light');
  await theme(host, 'dark'); await savePreview(host, 'desktop-dark'); await shot(host, 'result-dark'); await theme(host, 'light');
  await jana.getByText('Your answer').waitFor();
  await shot(jana, 'phone-result');

  // ---- second question runs only on the clock, in Slovak on the phone ----
  await host.getByRole('button', { name: 'Next question' }).click();
  await jana.getByRole('button', { name: 'Slovenčina' }).click();
  await jana.getByRole('button', { name: /Áno/ }).click();
  await jana.getByText('Odpoveď máme.').waitFor();
  await shot(jana, 'phone-yesno-sk');
  await host.getByText('100 %').waitFor();
  await host.getByRole('heading', { name: QUIZ.questions[2].title }).waitFor();

  // ---- a question with a right answer: a secret until the time is up ----
  assert.doesNotMatch(await jana.locator('body').innerText(), /[Ss]právn/);
  await jana.getByRole('button', { name: /Stores passwords/ }).click();
  await jana.getByText('Odpoveď máme.').waitFor();
  await shot(host, 'right-question');
  await host.getByRole('button', { name: 'Close voting' }).click();
  await host.getByText('Right answer').waitFor();
  await shot(host, 'right-result-light');
  await theme(host, 'dark'); await shot(host, 'right-result-dark'); await theme(host, 'light');
  await jana.getByText('Nesprávne.').waitFor();
  await shot(jana, 'phone-wrong-sk');
  await host.getByRole('button', { name: 'Next question' }).click();
  await host.getByRole('heading', { name: QUIZ.questions[3].title }).waitFor();

  // ---- multiple choice ----
  await jana.getByRole('button', { name: /A working cluster/ }).click();
  await jana.getByRole('button', { name: /New friends/ }).click();
  await jana.getByRole('button', { name: 'Odoslať' }).click();
  await jana.getByText('Odpoveď máme.').waitFor();
  await shot(jana, 'phone-multiple');
  await shot(host, 'question-with-image');
  await host.getByRole('button', { name: 'Close voting' }).click();

  // ---- the end: names, autoscroll, closed door ----
  await host.getByRole('heading', { name: "Here's how you voted." }).waitFor();
  assert.match(await host.locator('.overview-item').first().innerText(), /Jana/);
  await shot(host, 'overview-light');
  await host.getByRole('button', { name: 'Autoscroll' }).click();
  await host.waitForFunction(() => scrollY > 60);
  await host.mouse.move(600, 400);
  await host.mouse.wheel(0, 200);
  await host.getByRole('button', { name: 'Autoscroll' }).waitFor();
  await host.waitForTimeout(300);
  const stopped = await host.evaluate(() => scrollY);
  await host.waitForTimeout(500);
  assert.equal(await host.evaluate(() => scrollY), stopped, 'the wheel stops autoscroll');
  await theme(host, 'dark'); await shot(host, 'overview-dark'); await theme(host, 'light');
  await jana.getByText('Vďaka, Jana.').waitFor();
  await shot(jana, 'phone-end');
  const late = await open(phoneSize.viewport, phoneSize);
  await late.goto(joinUrl);
  await late.getByText('This quiz is over.').waitFor();

  // ---- the rest on a small screen and in Slovak ----
  await host.goto(APP);
  await host.getByText(QUIZ.title).waitFor();
  await shot(host, 'list');
  await host.getByRole('link', { name: 'Results' }).click();
  await host.getByRole('link', { name: /People: 11/ }).click();
  await host.getByText('Jana').first().waitFor();
  await host.setViewportSize({ width: 375, height: 812 });
  await host.goto(APP);
  await host.getByText(QUIZ.title).waitFor();
  await host.getByRole('button', { name: 'Slovenčina' }).click();
  await shot(host, 'list-phone-sk');
  await host.getByRole('link', { name: new RegExp(QUIZ.title) }).click();
  await host.getByLabel('Názov kvízu').waitFor();
  await shot(host, 'editor-phone-sk');
  await host.goto(`${APP}/terms`);
  await host.getByRole('heading', { level: 1 }).waitFor();
  await shot(host, 'terms-phone-sk');
  const visitor = await open({ width: 375, height: 812 });
  await visitor.goto(APP);
  await shot(visitor, 'login-phone');

  // ---- the picture for shared links, 1200 x 630, made from the login page ----
  const card = await open({ width: 1200, height: 630 });
  await card.goto(APP);
  await card.addStyleTag({ content: '.header-tools, .login-form, .devices, .floating, .footer { display: none !important } .login > main { display: block !important; padding-top: 70px !important } .login-hero { background: none !important; box-shadow: none !important }' });
  await card.screenshot({ path: path.join(PREVIEW, '..', 'og.png') });

  crowd.forEach((socket) => socket.close());
  assert.deepEqual(problems, []);
  console.log('The whole game went well. Pictures are in public/preview.');
} finally {
  await browser.close();
}
