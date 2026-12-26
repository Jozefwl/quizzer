import { HttpError, isDuplicate, notFound } from '../lib/errors.js';
import { Game } from '../models/Game.js';
import { Player } from '../models/Player.js';

const MAX_NAME = 30;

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

  for (let number = 1; ; number++) {
    const label = number === 1 ? name : `${name} (${number})`;
    try {
      return await Player.create({ gameId: game._id, name: label, nameKey: label.toLowerCase() });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
    }
  }
}
