/** Slowly scrolls down. A wheel, a touch or a key means the person took over. */
export function createAutoscroll(element, { pixelsPerSecond = 60, onStop }) {
  let frame = null;
  let last = 0;
  let position = 0; // browsers round scrollTop, so the exact place is kept here

  function step(now) {
    position += ((now - last) / 1000) * pixelsPerSecond;
    last = now;
    element.scrollTop = position;
    if (position >= element.scrollHeight - element.clientHeight) stop();
    else frame = requestAnimationFrame(step);
  }

  // Enter or Space on the stop button is a click, not a request to stop twice.
  const onKey = (event) => { if (!event.target.closest?.('[data-autoscroll]')) stop(); };

  function start() {
    if (frame !== null) return;
    position = element.scrollTop;
    last = performance.now();
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', onKey);
    frame = requestAnimationFrame(step);
  }

  function stop() {
    if (frame === null) return;
    cancelAnimationFrame(frame);
    frame = null;
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', onKey);
    onStop();
  }

  return { start, stop };
}
