import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { createAutoscroll } from '../lib/autoscroll.js';
import { Icon } from './Icon.jsx';
import { ResultBars } from './ResultBars.jsx';

/** All questions with results and names under each other. */
export function Overview({ items }) {
  const { t } = useI18n();
  const [scrolling, setScrolling] = useState(false);
  const scroll = useRef(null);
  useEffect(() => {
    scroll.current = createAutoscroll(document.scrollingElement ?? document.documentElement, { onStop: () => setScrolling(false) });
    return () => scroll.current.stop();
  }, []);

  function toggle() {
    if (scrolling) {
      scroll.current.stop();
    } else {
      setScrolling(true);
      scroll.current.start();
    }
  }

  if (items.length === 0) return <p className="lead">{t('overview_empty')}</p>;
  return (
    <>
      {items.map(({ question, answered, options }, i) => (
        <section className="overview-item" key={question.id}>
          <p className="muted">{t('host_question_of', { index: i + 1, total: items.length })} · {t('overview_answered', { count: answered })}</p>
          <h2>{question.title}</h2>
          {question.imageUrl && <img className="question-image" src={question.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" />}
          <ResultBars question={question} options={options} />
        </section>
      ))}
      <button type="button" className="button autoscroll" data-autoscroll onClick={toggle}>
        <Icon name={scrolling ? 'close' : 'down'} />{t(scrolling ? 'autoscroll_stop' : 'autoscroll_start')}
      </button>
    </>
  );
}
