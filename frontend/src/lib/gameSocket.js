import { io } from 'socket.io-client';

const RETRY_MS = 2000;
const ANSWER_MS = 5000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Later moments of a game have a higher number. */
const orderOf = ({ phase, index }) => (phase === 'finished' ? Infinity : index * 2 + (phase === 'result' ? 1 : 0));

/**
 * Open line to a game. socket.io reconnects by itself after a lost signal, and every
 * time the server first sends the whole state, so there is nothing to catch up on.
 *
 * getAuth is asked before every connection, because a creator's token lives 30 minutes
 * and a game may take longer.
 */
export function connectGame({ getAuth, onState, onProgress = () => {}, onStatus = () => {}, onClosed }) {
  let closed = false;
  let newest = -Infinity;
  // Some networks block WebSockets. Then socket.io falls back to ordinary requests.
  const socket = io({ auth: provideAuth, transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelayMax: 4000 });

  async function provideAuth(done) {
    while (!closed) {
      try {
        return done(await getAuth());
      } catch (error) {
        if (error.status === 401) return finish('unauthorized');
        await wait(RETRY_MS); // no network right now
      }
    }
  }

  function close() {
    closed = true;
    socket.close();
  }
  function finish(code) {
    close();
    onClosed(code);
  }

  socket.on('connect', () => onStatus(true));
  socket.on('disconnect', (reason) => {
    onStatus(false);
    // After this one reason socket.io waits for us. It happens when the backend restarts.
    if (reason === 'io server disconnect' && !closed) socket.connect();
  });
  socket.on('connect_error', async (error) => {
    onStatus(false);
    if (socket.active) return; // socket.io keeps trying
    if (error.message !== 'server_error') {
      finish(error.message);
      return;
    }
    await wait(RETRY_MS);
    if (!closed) socket.connect();
  });

  socket.on('game:state', (state) => {
    // Two messages can overtake each other. Never go back in time.
    if (orderOf(state) < newest) return;
    newest = orderOf(state);
    onState({ ...state, receivedAt: performance.now() });
  });
  socket.on('game:progress', onProgress);

  return {
    /** Send and wait for the answer of the server. Fails when it does not come in time. */
    emit: (event, payload) => socket.timeout(ANSWER_MS).emitWithAck(event, payload),
    close,
  };
}
