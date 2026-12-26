// The ticket of a player: { token, name }. It stays in the phone, so after a reload
// or a lost signal the server knows it is the same person.
const keyOf = (joinCode) => `quizzer-player-${joinCode.toUpperCase()}`;

export function loadTicket(joinCode) {
  try {
    return JSON.parse(localStorage.getItem(keyOf(joinCode)));
  } catch {
    return null;
  }
}
export const saveTicket = (joinCode, ticket) => localStorage.setItem(keyOf(joinCode), JSON.stringify(ticket));
export const dropTicket = (joinCode) => localStorage.removeItem(keyOf(joinCode));
