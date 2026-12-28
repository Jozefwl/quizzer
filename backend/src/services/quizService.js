import { HttpError, notFound } from '../lib/errors.js';
import { Game } from '../models/Game.js';
import { Quiz } from '../models/Quiz.js';
import { YES_NO, quizProblems } from './quizRules.js';

/** A question as people see it while voting. The right answer is left out on purpose. */
export const plainQuestion = ({ id, type, title, imageUrl, options, answerSeconds, resultSeconds }) => ({
  id, type, title, imageUrl, options: options.map((o) => ({ id: o.id, text: o.text })), answerSeconds, resultSeconds,
});

/** With the right answer: for the author, for copies and for the game itself. */
export const fullQuestion = (question) => ({ ...plainQuestion(question), correctId: question.correctId ?? '' });

/** Title, description and questions without anything from the database. */
export const quizContent = (quiz) => ({
  title: quiz.title, description: quiz.description, questions: quiz.questions.map(fullQuestion),
});

/** What the owner's editor gets. */
export function quizView(quiz, config) {
  const { uid, isTemplate, share, shareId, revision, updatedAt } = quiz;
  return {
    quiz: { uid, ...quizContent(quiz), isTemplate, share, shareUrl: share ? `${config.publicUrl}/s/${shareId}` : null, revision, updatedAt },
    problems: quizProblems(quiz),
  };
}

/** Every lookup includes the owner, so a foreign quiz is simply not found. */
export async function findOwnQuiz(ownerId, uid) {
  const quiz = await Quiz.findOne({ uid, ownerId });
  if (!quiz) throw notFound();
  return quiz;
}

export async function listQuizzes(ownerId) {
  const [quizzes, running] = await Promise.all([
    Quiz.find({ ownerId }).sort({ updatedAt: -1 }).lean(),
    Game.find({ ownerId, quizRunning: true }).select('uid quizId').lean(),
  ]);
  const gameOf = new Map(running.map((game) => [String(game.quizId), game.uid]));
  return quizzes.map((quiz) => ({
    uid: quiz.uid, title: quiz.title, description: quiz.description, isTemplate: quiz.isTemplate, share: quiz.share,
    updatedAt: quiz.updatedAt, questionCount: quiz.questions.length, runningGame: gameOf.get(String(quiz._id)) ?? null,
  }));
}

export async function createQuiz(ownerId, { title, templateUid }) {
  if (!templateUid) return Quiz.create({ ownerId, title });
  return Quiz.create({ ownerId, ...quizContent(await findOwnQuiz(ownerId, templateUid)) });
}

export async function duplicateQuiz(ownerId, uid, { asTemplate }) {
  return Quiz.create({ ownerId, ...quizContent(await findOwnQuiz(ownerId, uid)), isTemplate: asTemplate });
}

/** Save only when the editor has seen the latest version. */
export async function saveQuiz(ownerId, uid, { revision, title, description, questions }) {
  const cleaned = questions.map((question) => (question.type === 'yesno' ? { ...question, options: YES_NO } : question));
  const saved = await Quiz.findOneAndUpdate(
    { uid, ownerId, revision },
    { $set: { title, description, questions: cleaned }, $inc: { revision: 1 } },
    { returnDocument: 'after' },
  );
  return { saved, newer: saved ? null : await findOwnQuiz(ownerId, uid) };
}

export const conflict = (view) => new HttpError(409, 'revision_conflict', view);
