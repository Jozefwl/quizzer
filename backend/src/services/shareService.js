import { newShareId } from '../lib/ids.js';
import { notFound } from '../lib/errors.js';
import { Quiz } from '../models/Quiz.js';
import { isHttpsUrl } from './quizRules.js';
import { findOwnQuiz, plainQuestion, quizContent } from './quizService.js';

/** Switching off kills the link for good. Switching on again makes a new one. */
export async function setShare(ownerId, uid, share) {
  const quiz = await findOwnQuiz(ownerId, uid);
  if (share !== quiz.share) {
    quiz.share = share;
    quiz.shareId = share ? newShareId() : undefined;
    await quiz.save();
  }
  return quiz;
}

/** The only lookup without an owner: the quiz must be shared right now. */
export async function findSharedQuiz(shareId) {
  const quiz = await Quiz.findOne({ shareId, share: true });
  if (!quiz) throw notFound();
  return quiz;
}

export function sharedView(quiz) {
  const content = quizContent(quiz);
  // Strangers do not learn the right answers, a player could be one of them.
  // A draft may also hold a half-written image link. They get only proper ones.
  const questions = content.questions.map((q) => ({ ...plainQuestion(q), imageUrl: isHttpsUrl(q.imageUrl) ? q.imageUrl : '' }));
  return { quiz: { ...content, questions } };
}
