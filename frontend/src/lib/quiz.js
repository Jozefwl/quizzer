const newId = () => crypto.randomUUID().slice(0, 13);
export const MAX_OPTIONS = { single: 4, multiple: 8 };
export const MIN_OPTIONS = 2;

export const newOption = () => ({ id: newId(), text: '' });
export const newQuestion = () => ({
  id: newId(), type: 'single', title: '', imageUrl: '', answerSeconds: 20, resultSeconds: 8,
  options: Array.from({ length: 4 }, newOption),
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

export const EXAMPLE = {
  title: 'Kubernetes warm-up',
  description: 'A quick poll before we start',
  questions: [
    { type: 'single', title: 'How much experience do you have?', options: ['None', 'A little', 'A year', 'More'], answerSeconds: 20, resultSeconds: 8 },
    { type: 'yesno', title: 'Do you use Docker?' },
    { type: 'multiple', title: 'What do you know?', options: ['Pod', 'Service', 'Ingress'] },
  ],
};
