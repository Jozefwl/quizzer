import { useState } from 'react';
import { DevicePreview } from '../components/DevicePreview.jsx';
import { ErrorText } from '../components/ErrorText.jsx';
import { Field } from '../components/Field.jsx';
import { PasswordField } from '../components/PasswordField.jsx';
import { FloatingQuestions } from '../components/FloatingQuestions.jsx';
import { Page } from '../components/Header.jsx';
import { Landscape } from '../components/Landscape.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { send } from '../lib/http.js';
import * as session from '../lib/session.js';
import '../styles/login.css';

export function Login() {
  const { t } = useI18n();
  const [isNew, setNew] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      session.start(await send(isNew ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body }));
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }
  const switchMode = () => { setNew(!isNew); setError(null); };

  return (
    <Page className="login">
      <FloatingQuestions />
      <section className="login-hero">
        <h1><span>{t('hero_1')}</span> <span>{t('hero_2')}</span></h1>
        <p className="lead">{t('hero_text')}</p>
      </section>
      <form className="login-form" onSubmit={submit}>
        <h2>{t(isNew ? 'register_title' : 'login_title')}</h2>
        {isNew ? (
          <>
            <Field key="username" label={t('field_username')} hint={t('hint_username')} name="username" autoComplete="username" required minLength={3} maxLength={30} />
            <Field key="email" label={t('field_email')} name="email" type="email" autoComplete="email" required />
          </>
        ) : (
          <Field key="login" label={t('field_login')} name="login" autoComplete="username" required />
        )}
        <PasswordField label={t('field_password')} hint={isNew ? t('hint_password') : undefined} name="password"
          autoComplete={isNew ? 'new-password' : 'current-password'} required minLength={isNew ? 10 : undefined} />
        <ErrorText error={error} />
        <button type="submit" className="button wide" disabled={busy}>{t(isNew ? 'do_register' : 'do_login')}</button>
        <button type="button" className="link-button" onClick={switchMode}>{t(isNew ? 'to_login' : 'to_register')}</button>
      </form>
      <DevicePreview />
      <Landscape />
    </Page>
  );
}
