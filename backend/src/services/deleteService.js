import { HttpError } from '../lib/errors.js';
import { verifyPassword } from '../lib/passwords.js';
import { Answer } from '../models/Answer.js';
import { Game } from '../models/Game.js';
import { Player } from '../models/Player.js';
import { Quiz } from '../models/Quiz.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { User } from '../models/User.js';

async function deleteGames(filter) {
  const gameId = { $in: await Game.find(filter).distinct('_id') };
  await Answer.deleteMany({ gameId });
  await Player.deleteMany({ gameId });
  await Game.deleteMany({ _id: gameId });
}

/** Results belong to the quiz, so they go with it. */
export async function deleteQuiz(quiz) {
  if (await Game.exists({ quizId: quiz._id, quizRunning: true })) throw new HttpError(409, 'game_running');
  await deleteGames({ quizId: quiz._id });
  await quiz.deleteOne();
}

export async function deleteAccount(user, password, engine) {
  if (typeof password !== 'string' || !await verifyPassword(password, user.passwordHash)) {
    throw new HttpError(403, 'wrong_password');
  }
  const running = await Game.find({ ownerId: user._id, quizRunning: true }).select('uid');
  await Promise.all(running.map((game) => engine.end(game.uid)));
  await deleteGames({ ownerId: user._id });
  await Quiz.deleteMany({ ownerId: user._id });
  await RefreshToken.deleteMany({ userId: user._id });
  // The user goes last. If something fails before, the person can sign in and try again.
  await User.deleteOne({ _id: user._id });
}
