import { useI18n } from '../i18n/I18n.jsx';
import { useTheme } from '../lib/theme.js';

/** Real screenshots of the app, made by scripts/screenshots.mjs. */
export function DevicePreview() {
  const { t } = useI18n();
  const { theme } = useTheme();
  return (
    <div className="devices">
      <div className="laptop"><img src={`/preview/desktop-${theme}.webp`} alt={t('preview_desktop')} width="1280" height="800" /></div>
      <div className="phone"><img src="/preview/phone.webp" alt={t('preview_phone')} width="390" height="844" /></div>
    </div>
  );
}
