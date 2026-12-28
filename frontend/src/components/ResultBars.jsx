import { useI18n } from '../i18n/I18n.jsx';
import { optionText } from '../lib/quiz.js';
import { Icon } from './Icon.jsx';

export const letterOf = (index) => String.fromCharCode(65 + index);

/**
 * One bar per option, all in one colour, because length already says everything.
 * Every bar has its number next to it. Names come only in the final overview.
 * When the question has a right answer, the others step back. The tick and the words
 * say it too, so nobody has to rely on the colour.
 */
export function ResultBars({ question, options, correctId, mine = [] }) {
  const { t } = useI18n();
  return (
    <>
      <ul className="bars">
        {options.map((option, i) => (
          <li key={option.id} className={`bar-row ${!correctId ? '' : option.id === correctId ? 'right' : 'other'}`}>
            <span className="bar-label"><b>{letterOf(i)}</b> {optionText(question.options[i], t)}</span>{' '}
            <span className="bar-value"><strong>{option.percent} %</strong> <span className="muted">{t('votes', { count: option.count })}</span></span>
            <span className="bar-track"><span className="bar-fill" style={{ width: `${option.percent}%` }} /></span>
            {option.id === correctId && <span className="bar-right"><Icon name="check" />{t('right_answer')}</span>}
            {mine.includes(option.id) && <span className="bar-mine">{t('play_your_answer')}</span>}
            {option.names?.length > 0 && (
              <span className="names">{option.names.map((name) => <span key={name}>{name}</span>)}</span>
            )}
          </li>
        ))}
      </ul>
      {question.type === 'multiple' && <p className="muted note">{t('multiple_note')}</p>}
    </>
  );
}
