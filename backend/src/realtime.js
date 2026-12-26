import { Server } from 'socket.io';
import { Game } from './models/Game.js';
import { Player } from './models/Player.js';
import { userFromToken } from './middleware/requireUser.js';
import { submitAnswer } from './services/answerService.js';

const hostsOf = (uid) => `${uid}:hosts`;
const playersOf = (uid) => `${uid}:players`;

/**
 * The live part. A WebSocket stays open like a phone call, so the server can say
 * "next question" to everyone at the same moment.
 *
 * Server says:  game:state (whole situation), game:progress (big screen only)
 * Player says:  answer:submit
 * Creator says: host:start, host:skip, host:end
 */
export function attachRealtime(httpServer, { tokens, engine, clock }) {
  const io = new Server(httpServer, { serveClient: false, maxHttpBufferSize: 10_000 });

  // Runs once per connection, before anything else. The token says who is calling.
  io.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth ?? {};
      socket.data = auth.role === 'host' ? await identifyHost(auth) : await identifyPlayer(auth);
      next();
    } catch (error) {
      if (!error.expected) console.error(error);
      next(new Error(error.expected ? error.message : 'server_error'));
    }
  });

  const refuse = (message) => Object.assign(new Error(message), { expected: true });

  async function identifyHost({ token, gameUid }) {
    const user = await userFromToken(tokens, token);
    if (!user) throw refuse('unauthorized');
    const game = await Game.findOne({ uid: String(gameUid), ownerId: user._id });
    if (!game) throw refuse('not_found');
    return { role: 'host', gameUid: game.uid };
  }

  async function identifyPlayer({ token }) {
    let ticket;
    try {
      ticket = tokens.verifyPlayerToken(token);
    } catch {
      throw refuse('unauthorized');
    }
    const [player, game] = await Promise.all([
      Player.findOne({ _id: ticket.playerId, gameId: ticket.gameId }),
      Game.findById(ticket.gameId),
    ]);
    if (!player || !game) throw refuse('not_found');
    return { role: 'player', playerId: String(player._id), gameId: String(game._id), gameUid: game.uid };
  }

  async function sendProgress(uid) {
    if (!io.sockets.adapter.rooms.has(hostsOf(uid))) return;
    io.to(hostsOf(uid)).emit('game:progress', await engine.progress(uid));
  }

  /** Tell everyone in the game what is going on. Each player gets their own copy. */
  async function broadcast(uid) {
    const view = await engine.views(uid);
    if (!view) return;
    io.to(hostsOf(uid)).emit('game:state', await view.host());
    for (const socket of await io.in(playersOf(uid)).fetchSockets()) {
      socket.emit('game:state', view.player(socket.data.playerId));
    }
  }
  engine.onChange(broadcast);

  /** Run a handler, answer the caller and keep one bad message from stopping the server. */
  const reply = (handler, failure) => async (payload, ack) => {
    // socket.io passes the callback first when the message has no content.
    const done = typeof payload === 'function' ? payload : ack;
    const data = payload && typeof payload === 'object' ? payload : {};
    let result = failure;
    try {
      result = await handler(data);
    } catch (error) {
      console.error(error);
    }
    if (typeof done === 'function') done(result);
  };

  io.on('connection', async (socket) => {
    const { role, gameUid, gameId, playerId } = socket.data;
    const isHost = role === 'host';

    const hostOnly = (action) => reply(async (data) => {
      if (!isHost) return { ok: false };
      await action(data);
      return { ok: true };
    }, { ok: false });
    socket.on('host:start', hostOnly(() => engine.start(gameUid)));
    socket.on('host:skip', hostOnly((seen) => engine.skip(gameUid, seen)));
    socket.on('host:end', hostOnly(() => engine.end(gameUid)));

    if (!isHost) {
      // Votes of one phone are stored one after another, so the last tap always wins.
      let queue = Promise.resolve();
      const submit = reply(async ({ questionId, optionIds, now }) => {
        const result = await submitAnswer({ gameId, playerId, questionId, optionIds, now });
        if (result.status === 'accepted') await sendProgress(gameUid);
        return result;
      }, { status: 'error' });
      socket.on('answer:submit', (payload, ack) => {
        // The time counts from the arrival, waiting in the queue does not make a vote late.
        const data = payload && typeof payload === 'object' ? { ...payload, now: clock.now() } : payload;
        queue = queue.then(() => submit(data, ack));
      });
      socket.on('disconnect', () => {
        engine.playerOffline(gameUid, playerId);
        sendProgress(gameUid).catch(console.error);
      });
    }

    try {
      // First join the room, then read the state: a change in between is not missed.
      socket.join(isHost ? hostsOf(gameUid) : playersOf(gameUid));
      if (!isHost) engine.playerOnline(gameUid, playerId);
      socket.emit('game:state', await engine.snapshot(gameUid, { role, playerId }));
      if (!isHost) await sendProgress(gameUid);
    } catch (error) {
      console.error(error);
      socket.disconnect(true); // the client connects again and gets a fresh state
    }
  });

  return { close: () => io.close() };
}
