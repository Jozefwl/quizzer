import { useEffect, useRef, useState } from 'react';
import { connectGame } from './gameSocket.js';

/** Live game for a React page. Pass null instead of getAuth while there is no ticket yet. */
export function useGame(getAuth) {
  const [state, setState] = useState(null);
  const [progress, setProgress] = useState(null);
  const [online, setOnline] = useState(true);
  const [closed, setClosed] = useState(null);
  const connection = useRef(null);

  useEffect(() => {
    if (!getAuth) return undefined;
    setState(null);
    setClosed(null);
    const onState = (next) => {
      setState(next);
      setProgress(null); // the new state already has newer numbers
    };
    connection.current = connectGame({ getAuth, onState, onProgress: setProgress, onStatus: setOnline, onClosed: setClosed });
    return () => connection.current.close();
  }, [getAuth]);

  return { state, progress, online, closed, emit: (event, payload) => connection.current.emit(event, payload) };
}
