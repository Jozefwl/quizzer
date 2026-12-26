import { useI18n } from '../i18n/I18n.jsx';

// left (%), seconds for one trip, seconds already travelled
const LANES = [[3, 46, 5], [62, 58, 40], [30, 52, 22], [80, 44, 12], [14, 60, 48], [48, 50, 33], [88, 56, 28], [38, 64, 2]];

/** Decoration: questions slowly rise behind the page. Hidden from screen readers. */
export function FloatingQuestions() {
  const { t } = useI18n();
  return (
    <div className="floating" aria-hidden="true">
      {LANES.map(([left, duration, offset], i) => (
        <span key={i} style={{ left: `${left}%`, animationDuration: `${duration}s`, animationDelay: `-${offset}s` }}>{t(`float_${i + 1}`)}</span>
      ))}
    </div>
  );
}
