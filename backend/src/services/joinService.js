import { HttpError, isDuplicate, notFound } from '../lib/errors.js';
import { Game } from '../models/Game.js';
import { Player } from '../models/Player.js';

const MAX_NAME = 30;
const MAX_PLAYERS = 500;

/** One line, no invisible characters, at most 30 visible ones. HTML stays plain text. */
export function cleanName(input) {
  if (typeof input !== 'string') return '';
  const text = input.normalize('NFC').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim();
  return [...text].slice(0, MAX_NAME).join('').trim();
}

export async function findGameByCode(code) {
  const game = await Game.findOne({ joinCode: code.toUpperCase() });
  if (!game) throw notFound();
  return game;
}

/** Add a person to a running game. The second Jana becomes "Jana (2)". */
export async function joinGame(code, input) {
  const game = await findGameByCode(code);
  if (!game.quizRunning) throw new HttpError(410, 'game_over');
  const name = cleanName(input);
  if (!name) throw new HttpError(400, 'invalid_name');

  const others = await Player.find({ gameId: game._id }).select('nameKey').lean();
  if (others.length >= MAX_PLAYERS) throw new HttpError(409, 'game_full');
  const taken = new Set(others.map((player) => player.nameKey));

  for (let number = 1; ; number++) {
    const label = number === 1 ? name : `${name} (${number})`;
    if (taken.has(label.toLowerCase())) continue;
    try {
      return await Player.create({ gameId: game._id, name: label, nameKey: label.toLowerCase() });
    } catch (error) {
      // Another Jana joined a moment ago. Try the next number.
      if (!isDuplicate(error)) throw error;
    }
  }
}
