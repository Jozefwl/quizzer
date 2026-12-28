import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { NO_FILTER } from '../lib/quiz.js';

const TYPES = ['single', 'yesno', 'multiple'];

/** Search and filters above the questions in the editor. */
export function QuestionFilter({ questions, broken, filter, shown, onChange }) {
  const { t } = useI18n();
  const top = useRef(null);
  // Somebody deep in a long quiz should see the results from the first one.
  useEffect(() => {
    if (top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, [filter]);
  const kinds = [
    ['all', t('filter_all'), questions.length],
    ...TYPES.map((type) => [type, t(`type_${type}`), questions.filter((q) => q.type === type).length]),
    ['broken', t('filter_broken'), broken],
  ].filter(([kind, , count]) => count > 0 || kind === filter.kind);

  return (
    <>
      <div ref={top} className="find-top" />
      <div className="find" role="search">
        <input type="search" className="search" aria-label={t('search_questions')} placeholder={t('search_questions')}
          value={filter.text} onChange={(e) => onChange({ ...filter, text: e.target.value })} />
        <div className="chips">
          {kinds.map(([kind, label, count]) => (
            <button key={kind} type="button" aria-pressed={filter.kind === kind} onClick={() => onChange({ ...filter, kind })}>
              {label} <span>{count}</span>
            </button>
          ))}
        </div>
        {shown !== null && (
          <p className="find-result" role="status">
            {t('filter_shown', { shown, total: questions.length })}
            <button type="button" className="link-button" onClick={() => onChange(NO_FILTER)}>{t('filter_clear')}</button>
          </p>
        )}
      </div>
    </>
  );
}
