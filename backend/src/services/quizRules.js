import { nanoid } from 'nanoid';
import { HttpError } from '../lib/errors.js';
import { importSchema } from '../schemas/quiz.js';

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 12;
// Yes and no have fixed ids and no text. Every screen shows them in its own language.
export const YES_NO = [{ id: 'yes', text: '' }, { id: 'no', text: '' }];

const isWhole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function isHttpsUrl(text) {
  return URL.canParse(text) && new URL(text).protocol === 'https:';
}

function questionProblems(question) {
  const codes = [];
  if (!question.title.trim()) codes.push('no_question_title');
  if (question.imageUrl && !isHttpsUrl(question.imageUrl)) codes.push('bad_image');
  if (!isWhole(question.answerSeconds, 5, 600)) codes.push('bad_answer_seconds');
  if (!isWhole(question.resultSeconds, 3, 120)) codes.push('bad_result_seconds');

  if (question.type !== 'yesno') {
    if (question.options.length < MIN_OPTIONS) codes.push('too_few_options');
    else if (question.options.length > MAX_OPTIONS) codes.push('too_many_options');
    else if (question.options.some((option) => !option.text.trim())) codes.push('empty_option');
  }
  if (question.type === 'correct' && !question.options.some((option) => option.id === question.correctId)) codes.push('no_correct_option');
  return codes;
}

/** Everything that stops a quiz from being played. Questions are counted from 1. */
export function quizProblems(quiz) {
  const problems = [];
  if (!quiz.title.trim()) problems.push({ question: null, code: 'no_title' });
  if (quiz.questions.length === 0) problems.push({ question: null, code: 'no_questions' });
  quiz.questions.forEach((question, index) => {
    for (const code of questionProblems(question)) problems.push({ question: index + 1, code });
  });
  return problems;
}

/** Turn hand-written JSON into quiz content, or say exactly which question is wrong. */
export function importQuiz(input) {
  const result = importSchema.safeParse(input);
  const problems = result.success ? [] : result.error.issues.map(({ path }) => ({
    question: path[0] === 'questions' && typeof path[1] === 'number' ? path[1] + 1 : null,
    code: path[2] === 'type' ? 'bad_type' : 'bad_format',
  }));
  if (problems.length) throw new HttpError(400, 'invalid_quiz', { problems });

  const quiz = {
    ...result.data,
    questions: result.data.questions.map(({ correct, ...question }) => {
      const options = question.type === 'yesno' ? YES_NO : question.options.map((text) => ({ id: nanoid(6), text }));
      return { ...question, id: nanoid(10), options, correctId: (question.type === 'correct' && options[correct - 1]?.id) || '' };
    }),
  };
  const missing = quizProblems(quiz);
  if (missing.length) throw new HttpError(400, 'invalid_quiz', { problems: missing });
  return quiz;
}

/** The opposite of importQuiz. */
export function exportQuiz(quiz) {
  return {
    title: quiz.title,
    description: quiz.description,
    questions: quiz.questions.map(({ type, title, imageUrl, options, correctId, answerSeconds, resultSeconds }) => ({
      type, title, imageUrl,
      ...(type === 'yesno' ? {} : { options: options.map((option) => option.text) }),
      // Zero would mean "none", for a draft where nothing is marked yet.
      ...(type === 'correct' ? { correct: options.findIndex((option) => option.id === correctId) + 1 } : {}),
      answerSeconds, resultSeconds,
    })),
  };
}
