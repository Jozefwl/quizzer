/*
 * Safety copy of a quiz while its last change is not on the server yet.
 * It survives a lost network, a closed tab and an expired sign-in.
 */
const keyOf = (uid) => `quizzer-draft-${uid}`;
let leaving = Promise.resolve();

export const contentOf = ({ title, description, questions }) => ({ title, description, questions });

export function keepDraft(uid, revision, quiz) {
  try {
    localStorage.setItem(keyOf(uid), JSON.stringify({ revision, ...contentOf(quiz) }));
  } catch {
    // Storage is full or blocked. Saving to the server still works.
  }
}
export function readDraft(uid) {
  try {
    return JSON.parse(localStorage.getItem(keyOf(uid)));
  } catch {
    return null;
  }
}
export const dropDraft = (uid) => localStorage.removeItem(keyOf(uid));

/** Same text, whatever the order of the fields. */
export function sameContent(a, b) {
  const plain = ({ title, description, questions }) => JSON.stringify([title, description, questions.map((q) => [
    q.id, q.type, q.title, q.imageUrl, q.answerSeconds, q.resultSeconds,
    q.type === 'correct' ? q.correctId : '',
    // Yes and no are fixed, the editor may still remember older options.
    q.type === 'yesno' ? [] : q.options.map((o) => [o.id, o.text]),
  ])]);
  return plain(a) === plain(b);
}

/** The editor is closing and its last save is on the way. Other pages wait for it. */
export const setLeaving = (promise) => { leaving = promise; };
export const lastSave = () => leaving;
