import { useEffect, useState } from 'react';

/**
 * Seconds until the phase ends. The server sends its own time with every state,
 * so we only measure how long ago the state arrived. A wrong clock does no harm.
 */
export function secondsLeft({ phaseEndsAt, serverNow, receivedAt }, now) {
  if (!phaseEndsAt) return null;
  return Math.max(0, Math.ceil((phaseEndsAt - serverNow - (now - receivedAt)) / 1000));
}

export function useCountdown(state) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    setNow(performance.now());
    if (!state?.phaseEndsAt) return undefined;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [state]);
  return state ? secondsLeft(state, Math.max(now, state.receivedAt)) : null;
}
