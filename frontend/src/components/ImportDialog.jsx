import { useState } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { exampleQuiz } from '../lib/quiz.js';
import { Dialog } from './Dialog.jsx';
import { ErrorText } from './ErrorText.jsx';
import { Field } from './Field.jsx';

export function ImportDialog({ onClose, onCreated }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      setError({ text: 'import_not_json' });
      return;
    }
    try {
      onCreated((await api('/api/quizzes/import', { method: 'POST', body })).quiz);
    } catch (failure) {
      setError(failure);
    }
  }
  const fill = (value) => { setText(value); setError(null); };

  return (
    <Dialog title={t('import_title')} onClose={onClose}>
      <form onSubmit={submit}>
        <p>{t('import_text')}</p>
        <Field as="textarea" className="code" label={t('import_field')} value={text} onChange={(e) => fill(e.target.value)} rows={12} spellCheck={false} required />
        <div className="row">
          <label className="button quiet small file">
            {t('import_file')}
            <input type="file" accept=".json,application/json" onChange={async (e) => { if (e.target.files[0]) fill(await e.target.files[0].text()); }} />
          </label>
          <button type="button" className="button quiet small" onClick={() => fill(JSON.stringify(exampleQuiz(t), null, 2))}>{t('import_example')}</button>
        </div>
        <ErrorText error={error} />
        <div className="dialog-actions">
          <button type="button" className="button quiet" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="button">{t('import_do')}</button>
        </div>
      </form>
    </Dialog>
  );
}
