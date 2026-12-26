import { useI18n } from '../i18n/I18n.jsx';
import { useTheme } from '../lib/theme.js';
import { Icon } from './Icon.jsx';

export function ThemeSwitch() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className="icon-button" onClick={() => setTheme(next)} aria-label={t(`theme_${next}`)} title={t(`theme_${next}`)}>
      <Icon name={next === 'dark' ? 'moon' : 'sun'} />
    </button>
  );
}
