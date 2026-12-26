import { isDuplicate } from '../lib/errors.js';
import { Answer } from '../models/Answer.js';
import { Game } from '../models/Game.js';

/** Returns the chosen ids in the order of the question, or null when the choice makes no sense. */
function cleanChoice(question, optionIds) {
  if (!Array.isArray(optionIds)) return null;
  const chosen = question.options.map((option) => option.id).filter((id) => optionIds.includes(id));
  // Unknown ids and repeated ids make the lengths differ.
  if (chosen.length !== optionIds.length || chosen.length === 0) return null;
  if (question.type !== 'multiple' && chosen.length !== 1) return null;
  return chosen;
}

/**
 * Store a vote. The answer always tells the phone what happened:
 * accepted | updated | unchanged | too_late | invalid
 */
export async function submitAnswer({ gameId, playerId, questionId, optionIds, now }) {
  const game = await Game.findById(gameId);
  const index = game?.questions.findIndex((question) => question.id === questionId) ?? -1;
  if (index < 0) return { status: 'invalid' };

  // The server clock decides, whatever the phone thinks.
  const open = game.quizRunning && game.phase === 'question' && index === game.currentIndex && now < game.phaseEndsAt.getTime();
  if (!open) return { status: 'too_late' };

  const choice = cleanChoice(game.questions[index], optionIds);
  if (!choice) return { status: 'invalid' };

  const key = { gameId: game._id, questionId, playerId };
  try {
    await Answer.create({ ...key, optionIds: choice });
    return { status: 'accepted' };
  } catch (error) {
    if (!isDuplicate(error)) throw error;
  }
  // There already is an answer. The filter skips it when it says the same thing.
  const changed = await Answer.findOneAndUpdate(
    { ...key, optionIds: { $ne: choice } },
    { $set: { optionIds: choice }, $inc: { changes: 1 } },
  );
  return { status: changed ? 'updated' : 'unchanged' };
}
