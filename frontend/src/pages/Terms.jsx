import { Page } from '../components/Header.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { ISSUES_URL } from '../lib/links.js';

export function Terms() {
  const { t } = useI18n();
  return (
    <Page className="reading">
      <h1>{t('terms_title')}</h1>
      <h2>{t('terms_server_title')}</h2>
      <p>{t('terms_server')}</p>
      <p>{t('terms_care')}</p>
      <h2>{t('terms_issues_title')}</h2>
      <p>{t('terms_issues')} <a href={ISSUES_URL}>{ISSUES_URL.replace('https://', '')}</a></p>
      <h2>{t('terms_ai_title')}</h2>
      <p>{t('terms_ai')}</p>
      <h2>{t('terms_data_title')}</h2>
      <ul>
        {['account', 'player', 'browser', 'images'].map((key) => <li key={key}>{t(`terms_data_${key}`)}</li>)}
      </ul>
      <h2>{t('terms_delete_title')}</h2>
      <p>{t('terms_delete')}</p>
    </Page>
  );
}
