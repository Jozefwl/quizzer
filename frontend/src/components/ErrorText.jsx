import { useI18n } from '../i18n/I18n.jsx';
import { problemText } from '../lib/quiz.js';

/** Shows an ApiError in the current language, with the list of quiz mistakes if there is one. */
export function ErrorText({ error }) {
  const { t } = useI18n();
  if (!error) return null;
  const problems = error.details?.problems ?? [];
  return (
    <div role="alert" className="error">
      {t(error.text ?? `err_${error.code ?? 'server_error'}`)}
      {problems.length > 0 && <ul>{problems.map((p, i) => <li key={i}>{problemText(p, t)}</li>)}</ul>}
    </div>
  );
}
