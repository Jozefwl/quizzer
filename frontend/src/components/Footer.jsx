import { Link } from 'react-router';
import { useI18n } from '../i18n/I18n.jsx';
import { REPO_URL } from '../lib/links.js';

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <span>{t('design_by')}</span>
      <nav>
        <Link to="/terms">{t('terms')}</Link>
        <a href={REPO_URL}>GitHub</a>
      </nav>
    </footer>
  );
}
