import { useState } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { Field } from './Field.jsx';

/** Password with a button that shows what was typed. Most failed sign-ins are typing mistakes. */
export function PasswordField(props) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  return (
    <div className="password">
      <Field {...props} type={shown ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" />
      <button type="button" className="password-toggle" aria-label={t(shown ? 'password_hide_label' : 'password_show_label')} onClick={() => setShown(!shown)}>
        {t(shown ? 'password_hide' : 'password_show')}
      </button>
    </div>
  );
}
