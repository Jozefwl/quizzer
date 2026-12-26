import { Link } from 'react-router';
import { Page } from '../components/Header.jsx';
import { useI18n } from '../i18n/I18n.jsx';

export function NotFound({ title = 'not_found_title', text = 'not_found_text' }) {
  const { t } = useI18n();
  return (
    <Page className="reading">
      <h1>{t(title)}</h1>
      <p>{t(text)}</p>
      <p><Link className="button" to="/">{t('back_home')}</Link></p>
    </Page>
  );
}
