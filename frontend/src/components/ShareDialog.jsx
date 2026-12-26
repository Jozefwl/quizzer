import { useState } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { Dialog } from './Dialog.jsx';
import { ErrorText } from './ErrorText.jsx';
import { Field } from './Field.jsx';

export function ShareDialog({ quiz, onChange, onClose }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);

  async function toggle() {
    setCopied(false);
    try {
      onChange(await api(`/api/quizzes/${quiz.uid}/share`, { method: 'PUT', body: { share: !quiz.share } }));
      setError(null);
    } catch (failure) {
      setError(failure);
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(quiz.shareUrl);
    setCopied(true);
  }

  return (
    <Dialog title={t('share_title')} onClose={onClose}>
      <p>{t('share_text')}</p>
      <button type="button" role="switch" aria-checked={quiz.share} className="toggle" onClick={toggle}>
        <i aria-hidden="true" />{t(quiz.share ? 'share_on' : 'share_off')}
      </button>
      {quiz.share && (
        <div className="row bottom">
          <Field className="grow" label={t('share_link')} value={quiz.shareUrl} readOnly onFocus={(e) => e.target.select()} />
          <button type="button" className="button" onClick={copy}>{t(copied ? 'copied' : 'copy')}</button>
        </div>
      )}
      <ErrorText error={error} />
    </Dialog>
  );
}
