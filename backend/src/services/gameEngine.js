import { HttpError, isDuplicate } from '../lib/errors.js';
import { Answer } from '../models/Answer.js';
import { Game } from '../models/Game.js';
import { Player } from '../models/Player.js';
import { quizProblems } from './quizRules.js';
import { fullQuestion, plainQuestion } from './quizService.js';
import { overview, tallyQuestion } from './tally.js';

// A game somebody forgot to end must not stay open to the internet.
const MAX_GAME_MS = 4 * 60 * 60 * 1000;
const RETRY_MS = 2000;

/**
 * Runs all games. The way a game goes:
 *
 *   lobby --start--> question --time or skip--> result --time or skip--> next question
 *                                                                    \-> finished
 *
 * The current phase lives in MongoDB, timers only say "look now". Every move is one
 * conditional update ("if it is still question 3, close it"), so a timer and a click
 * that come together cannot both move the game.
 */
export function createGameEngine({ clock }) {
  const timers = new Map(); // game uid -> timer
  const known = new Map(); // game uid -> where the game was when its timer was set
  const online = new Map(); // game uid -> Map(player id -> number of open tabs)
  let onChange = () => {};

  const placeOf = (game) => `${game.phase} ${game.currentIndex}`;

  function clearTimer(uid) {
    known.delete(uid);
    clock.clearTimeout(timers.get(uid));
    timers.delete(uid);
  }

  function schedule(game) {
    clearTimer(game.uid);
    if (!game.quizRunning) return;
    known.set(game.uid, placeOf(game));
    const closesAt = game.startedAt.getTime() + MAX_GAME_MS;
    const wakeAt = Math.min(game.phaseEndsAt?.getTime() ?? Infinity, closesAt);
    const seen = { phase: game.phase, index: game.currentIndex };

    const wake = async () => {
      try {
        // In the lobby the only alarm is the closing time, so it must never start the game,
        // even when the timer fires a millisecond early.
        if (game.phase === 'lobby' || clock.now() >= closesAt) await end(game.uid);
        else await advance(game.uid, seen);
      } catch (error) {
        // For example a short database outage. The game waits and tries again.
        console.error('Game could not move on', game.uid, error);
        timers.set(game.uid, clock.setTimeout(wake, RETRY_MS));
      }
    };
    timers.set(game.uid, clock.setTimeout(wake, wakeAt - clock.now()));
  }

  /** Where the game goes from the phase it is in now. */
  function nextStep(game) {
    const at = (seconds) => new Date(clock.now() + seconds * 1000);
    if (game.phase === 'question') {
      return { phase: 'result', phaseEndsAt: at(game.questions[game.currentIndex].resultSeconds) };
    }
    const index = game.currentIndex + 1;
    if (index < game.questions.length) {
      return { phase: 'question', currentIndex: index, phaseEndsAt: at(game.questions[index].answerSeconds) };
    }
    return finishedStep();
  }

  /** Everybody here now, and also those who voted and then locked their phone. */
  const countPeople = (uid, answers) => new Set([...(online.get(uid)?.keys() ?? []), ...answers.map((answer) => String(answer.playerId))]).size;

  const finishedStep = () => ({ phase: 'finished', quizRunning: false, phaseEndsAt: null, endedAt: new Date(clock.now()) });

  async function apply(filter, step) {
    const game = await Game.findOneAndUpdate({ ...filter, quizRunning: true }, { $set: step }, { returnDocument: 'after' });
    // Null means somebody else moved the game first. Nothing to do.
    if (!game) return;
    schedule(game);
    if (!game.quizRunning) online.delete(game.uid);
    await onChange(game.uid);
  }

  /** Move one step, but only from the phase the caller has seen. */
  async function advance(uid, seen) {
    const game = await Game.findOne({ uid });
    if (!game?.quizRunning || game.phase !== seen.phase || game.currentIndex !== seen.index) return;
    await apply({ uid, phase: game.phase, currentIndex: game.currentIndex }, nextStep(game));
  }

  const end = (uid) => apply({ uid }, finishedStep());

  /** Open a game for a quiz, or return the one that is already running. */
  async function create(quiz) {
    const running = () => Game.findOne({ quizId: quiz._id, quizRunning: true });
    const existing = await running();
    if (existing && existing.phase !== 'lobby') return existing;

    const problems = quizProblems(quiz);
    if (problems.length) throw new HttpError(400, 'quiz_not_ready', { problems });
    const content = { title: quiz.title.trim(), questions: quiz.questions.map(fullQuestion) };

    if (existing) {
      // Nobody has seen a question yet, so a correction made in the meantime still gets in.
      const updated = await Game.findOneAndUpdate({ uid: existing.uid, phase: 'lobby' }, { $set: content }, { returnDocument: 'after' });
      if (updated) await onChange(updated.uid);
      return updated ?? existing;
    }
    try {
      const game = await Game.create({
        quizId: quiz._id,
        ownerId: quiz.ownerId,
        ...content,
        startedAt: new Date(clock.now()),
      });
      schedule(game);
      return game;
    } catch (error) {
      // Two windows pressed Start together: the unique index let only one through.
      const winner = isDuplicate(error) ? await running() : null;
      if (!winner) throw error;
      return winner;
    }
  }

  /**
   * Read a game once and prepare what each side may see.
   * Names are only in host(), and answers with names only after the end.
   */
  async function views(uid) {
    const game = await Game.findOne({ uid }).lean();
    if (!game) return null;
    const current = game.questions[game.currentIndex];
    const finished = game.phase === 'finished';
    const answers = current
      ? await Answer.find(finished ? { gameId: game._id } : { gameId: game._id, questionId: current.id }).sort({ createdAt: 1 }).lean()
      : [];
    const currentAnswers = answers.filter((answer) => answer.questionId === current?.id);

    const shared = {
      uid: game.uid,
      title: game.title,
      phase: game.phase,
      quizRunning: game.quizRunning,
      index: game.currentIndex,
      total: game.questions.length,
      question: current && !finished ? plainQuestion(current) : null,
      phaseEndsAt: game.phaseEndsAt?.getTime() ?? null,
      serverNow: clock.now(),
      connected: countPeople(uid, currentAnswers),
      answered: currentAnswers.length,
      results: game.phase === 'result' ? tallyQuestion(current, currentAnswers) : null,
    };

    return {
      async host() {
        const players = await Player.find({ gameId: game._id }).sort({ joinedAt: 1 }).lean();
        return {
          ...shared,
          joinCode: game.joinCode,
          players: players.map((player) => player.name),
          overview: finished ? overview(game.questions.slice(0, game.currentIndex + 1), answers, players) : null,
        };
      },
      player(playerId) {
        const own = finished ? null : currentAnswers.find((answer) => String(answer.playerId) === String(playerId));
        return { ...shared, yourAnswer: own?.optionIds ?? null };
      },
    };
  }

  return {
    create,
    end,
    views,
    start: (uid) => advance(uid, { phase: 'lobby', index: -1 }),
    /** `seen` is what the creator had on screen, so a double click moves only once. */
    async skip(uid, seen) {
      if (seen.phase === 'question' || seen.phase === 'result') await advance(uid, seen);
    },

    async snapshot(uid, viewer) {
      const view = await views(uid);
      if (!view) return null;
      return viewer.role === 'host' ? view.host() : view.player(viewer.playerId);
    },

    /**
     * Compare our timers with the database. At the start it picks up all running games.
     * Later it notices games moved by another backend: during an update the old and the new
     * one run together for a moment, and people may be connected to either of them.
     */
    async sync() {
      const running = await Game.find({ quizRunning: true }).select('uid phase currentIndex').lean();
      const changed = new Set(known.keys());
      for (const game of running) {
        if (known.get(game.uid) === placeOf(game)) changed.delete(game.uid);
        else changed.add(game.uid);
      }
      for (const uid of changed) {
        // Read again, we may have moved the game ourselves in the meantime.
        const game = await Game.findOne({ uid });
        if (game?.quizRunning && known.get(uid) === placeOf(game)) continue;
        if (game) schedule(game);
        else clearTimer(uid);
        if (!game?.quizRunning) online.delete(uid);
        await onChange(uid);
      }
    },

    /** Small update for the big screen between two phases. */
    async progress(uid) {
      const game = await Game.findOne({ uid }).lean();
      const questionId = game?.questions[game.currentIndex]?.id;
      const [answers, players] = await Promise.all([
        questionId ? Answer.find({ gameId: game._id, questionId }).select('playerId').lean() : [],
        Player.find({ gameId: game?._id }).sort({ joinedAt: 1 }).select('name').lean(),
      ]);
      return { index: game?.currentIndex, connected: countPeople(uid, answers), answered: answers.length, players: players.map((player) => player.name) };
    },

    playerOnline(uid, playerId) {
      if (!online.has(uid)) online.set(uid, new Map());
      const tabs = online.get(uid);
      tabs.set(playerId, (tabs.get(playerId) ?? 0) + 1);
    },
    playerOffline(uid, playerId) {
      const tabs = online.get(uid);
      const left = (tabs?.get(playerId) ?? 0) - 1;
      if (left > 0) tabs.set(playerId, left);
      else tabs?.delete(playerId);
    },

    /** Called after every change of phase. */
    onChange(listener) { onChange = listener; },
    stop() { for (const uid of [...timers.keys()]) clearTimer(uid); },
  };
}
