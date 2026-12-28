import test from 'node:test';
import assert from 'node:assert/strict';
import { exportQuiz, importQuiz, quizProblems } from '../src/services/quizRules.js';

const question = (changes = {}) => ({
  id: 'q1', type: 'single', title: 'Pick one', imageUrl: '', answerSeconds: 20, resultSeconds: 8,
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], ...changes,
});
const options = (count) => Array.from({ length: count }, (_, i) => ({ id: `o${i}`, text: `Option ${i}` }));
const problemsOf = (changes) => quizProblems({ title: 'Quiz', questions: [question(changes)] }).map((p) => p.code);

test('a complete quiz has no problems', () => {
  assert.deepEqual(quizProblems({ title: 'Quiz', questions: [question()] }), []);
});

test('a quiz needs a title and a question', () => {
  assert.deepEqual(quizProblems({ title: '  ', questions: [] }), [
    { question: null, code: 'no_title' }, { question: null, code: 'no_questions' },
  ]);
});

test('problems carry the question number counted from 1', () => {
  const quiz = { title: 'Quiz', questions: [question(), question({ id: 'q2', title: '' })] };
  assert.deepEqual(quizProblems(quiz), [{ question: 2, code: 'no_question_title' }]);
});

test('option counts follow the question type', () => {
  assert.deepEqual(problemsOf({ options: options(1) }), ['too_few_options']);
  assert.deepEqual(problemsOf({ options: options(4) }), []);
  for (const type of ['single', 'multiple']) {
    assert.deepEqual(problemsOf({ type, options: options(12) }), []);
    assert.deepEqual(problemsOf({ type, options: options(13) }), ['too_many_options']);
  }
  assert.deepEqual(problemsOf({ options: [{ id: 'a', text: 'A' }, { id: 'b', text: ' ' }] }), ['empty_option']);
});

test('times have limits', () => {
  assert.deepEqual(problemsOf({ answerSeconds: 5, resultSeconds: 120 }), []);
  for (const answerSeconds of [4, 601, 10.5, null]) assert.deepEqual(problemsOf({ answerSeconds }), ['bad_answer_seconds']);
  for (const resultSeconds of [2, 121]) assert.deepEqual(problemsOf({ resultSeconds }), ['bad_result_seconds']);
});

test('an image must be an https link', () => {
  assert.deepEqual(problemsOf({ imageUrl: 'https://example.com/a.png' }), []);
  for (const imageUrl of ['http://example.com/a.png', 'javascript:alert(1)', 'data:image/png;base64,AA', 'example']) {
    assert.deepEqual(problemsOf({ imageUrl }), ['bad_image'], imageUrl);
  }
});

test('the example from the design imports with default times', () => {
  const quiz = importQuiz({
    title: 'Úvod do Kubernetes',
    description: 'Rýchla anketa na začiatok kurzu',
    questions: [
      { type: 'single', title: 'Koľko máš skúseností?', imageUrl: 'https://example.com/obrazok.png', options: ['Žiadne', 'Trochu', 'Rok', 'Viac rokov'], answerSeconds: 30, resultSeconds: 5 },
      { type: 'yesno', title: 'Používaš Docker?' },
      { type: 'multiple', title: 'Čo poznáš?', options: ['Pod', 'Service', 'Ingress'] },
    ],
  });
  assert.equal(quiz.questions.length, 3);
  assert.equal(quiz.questions[0].answerSeconds, 30);
  assert.deepEqual(quiz.questions[0].options.map((o) => o.text), ['Žiadne', 'Trochu', 'Rok', 'Viac rokov']);
  assert.deepEqual(quiz.questions[1].options, [{ id: 'yes', text: '' }, { id: 'no', text: '' }]);
  assert.equal(quiz.questions[2].answerSeconds, 15);
  assert.equal(quiz.questions[2].resultSeconds, 8);
  assert.equal(new Set(quiz.questions.map((q) => q.id)).size, 3);
});

test('import says which question is wrong and why', () => {
  const problems = (input) => {
    try { importQuiz(input); } catch (error) { assert.equal(error.status, 400); return error.details.problems; }
    return assert.fail('import should fail');
  };
  const ok = { type: 'yesno', title: 'Fine?' };
  assert.deepEqual(problems({ title: 'T', questions: [ok, { type: 'single', title: 'X', options: ['one'] }] }), [{ question: 2, code: 'too_few_options' }]);
  assert.deepEqual(problems({ title: 'T', questions: [ok, { type: 'essay', title: 'X' }] }), [{ question: 2, code: 'bad_type' }]);
  assert.deepEqual(problems({ title: 'T', questions: [{ ...ok, title: 5 }] }), [{ question: 1, code: 'bad_format' }]);
  assert.deepEqual(problems([]), [{ question: null, code: 'bad_format' }]);
  assert.deepEqual(problems(null), [{ question: null, code: 'bad_format' }]);
});

test('a question with a right answer needs one of its options marked', () => {
  assert.deepEqual(problemsOf({ type: 'correct', correctId: 'b' }), []);
  assert.deepEqual(problemsOf({ type: 'correct', correctId: '' }), ['no_correct_option']);
  assert.deepEqual(problemsOf({ type: 'correct', correctId: 'gone' }), ['no_correct_option']);
  assert.deepEqual(problemsOf({ type: 'single', correctId: '' }), []);
});

test('the right answer is imported and exported as a number counted from 1', () => {
  const file = { title: 'T', questions: [{ type: 'correct', title: '2 + 2', options: ['3', '4'], correct: 2 }] };
  const quiz = importQuiz(file);
  assert.equal(quiz.questions[0].correctId, quiz.questions[0].options[1].id);
  assert.equal(exportQuiz(quiz).questions[0].correct, 2);
  assert.ok(!('correct' in exportQuiz(importQuiz({ title: 'T', questions: [{ type: 'yesno', title: 'X' }] })).questions[0]));
  for (const correct of [0, 3, undefined]) {
    assert.throws(() => importQuiz({ title: 'T', questions: [{ ...file.questions[0], correct }] }), { details: { problems: [{ question: 1, code: 'no_correct_option' }] } });
  }
});
