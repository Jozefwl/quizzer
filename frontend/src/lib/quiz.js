const newId = () => crypto.randomUUID().slice(0, 13);
export const QUESTION_TYPES = ['single', 'yesno', 'multiple', 'correct'];
export const MAX_OPTIONS = 12;
export const MIN_OPTIONS = 2;

export const newOption = () => ({ id: newId(), text: '' });
export const newQuestion = () => ({
  id: newId(), type: 'single', title: '', imageUrl: '', answerSeconds: 15, resultSeconds: 8,
  options: Array.from({ length: 4 }, newOption), correctId: '',
});

/** Change the type. Written options stay, also behind "yes or no", in case the person changes their mind. */
export function withType(question, type) {
  const fixed = question.options.some((option) => option.id === 'yes');
  return { ...question, type, options: type !== 'yesno' && fixed ? newQuestion().options : question.options };
}

/** Yes and no have no text in the data, each screen says them in its own language. */
export const optionText = (option, t) => (option.id === 'yes' || option.id === 'no' ? t(option.id) : option.text);

export const isHttpsUrl = (text) => URL.canParse(text) && new URL(text).protocol === 'https:';

export const problemText = ({ question, code }, t) =>
  (question ? `${t('question_number', { number: question })}: ${t(`problem_${code}`)}` : t(`problem_${code}`));

export const NO_FILTER = { text: '', kind: 'all' };
// "vonavka" finds "voňavka", people often write without accents.
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Does the question fit the search and the chosen filter? Every word has to be somewhere in it. */
export function fitsFilter(question, isBroken, { text, kind }) {
  if (kind === 'broken' ? !isBroken : kind !== 'all' && question.type !== kind) return false;
  const content = plain([question.title, ...question.options.map((option) => option.text)].join(' '));
  return plain(text).split(/\s+/).every((word) => content.includes(word));
}

/** The example quiz in the language of the person. */
export const exampleQuiz = (t) => ({
  title: t('example_title'),
  description: t('example_description'),
  questions: [
    { type: 'single', title: t('example_q1'), options: t('example_q1_options').split('|'), answerSeconds: 15, resultSeconds: 8 },
    { type: 'yesno', title: t('example_q2') },
    { type: 'multiple', title: t('example_q3'), options: t('example_q3_options').split('|') },
  ],
});
