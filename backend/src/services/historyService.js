import { HttpError, notFound } from '../lib/errors.js';
import { Game } from '../models/Game.js';
import { Player } from '../models/Player.js';

const gameSummary = (game, players) => ({
  uid: game.uid, title: game.title, startedAt: game.startedAt, endedAt: game.endedAt, quizRunning: game.quizRunning, players,
});

/** All games of one quiz, newest first. */
export async function listGames(quiz) {
  const games = await Game.find({ quizId: quiz._id }).sort({ startedAt: -1 }).select('-questions').lean();
  const counts = await Player.aggregate([
    { $match: { gameId: { $in: games.map((game) => game._id) } } },
    { $group: { _id: '$gameId', players: { $sum: 1 } } },
  ]);
  const playersOf = new Map(counts.map((row) => [String(row._id), row.players]));
  return games.map((game) => gameSummary(game, playersOf.get(String(game._id)) ?? 0));
}

/** Results with names: only for the owner and only after the end. */
export async function gameResults(ownerId, uid, engine) {
  const game = await Game.findOne({ uid, ownerId });
  if (!game) throw notFound();
  if (game.quizRunning) throw new HttpError(409, 'game_running');
  const { overview, players } = await engine.snapshot(uid, { role: 'host' });
  return { game: gameSummary(game, players.length), overview };
}
