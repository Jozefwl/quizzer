// The game never touches Date or setTimeout directly. Tests pass a clock they can move by hand.
export const realClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
};
