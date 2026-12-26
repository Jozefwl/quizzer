import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ConfirmDialog } from '../components/Dialog.jsx';
import { ErrorText } from '../components/ErrorText.jsx';
import { Page } from '../components/Header.jsx';
import { ImportDialog } from '../components/ImportDialog.jsx';
import { Menu } from '../components/Menu.jsx';
import { PasswordField } from '../components/PasswordField.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { lastSave, readDraft } from '../lib/drafts.js';
import { exampleQuiz } from '../lib/quiz.js';
import * as session from '../lib/session.js';
import '../styles/creator.css';

export function Dashboard() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null); // 'import' | { remove: quiz }

  const load = () => lastSave().then(() => api('/api/quizzes')).then((data) => setQuizzes(data.quizzes), setError);
  useEffect(() => { load(); }, []);

  /** Run a request, show its error, return its data. */
  async function act(path, options) {
    setError(null);
    try {
      return await api(path, options) ?? true;
    } catch (failure) {
      setError(failure);
      return null;
    }
  }
  const openEditor = (data) => data && navigate(`/quiz/${data.quiz.uid}`);
  const create = async (body = {}) => openEditor(await act('/api/quizzes', { method: 'POST', body }));
  async function duplicate(quiz) {
    if (await act(`/api/quizzes/${quiz.uid}/duplicate`, { method: 'POST', body: { asTemplate: quiz.isTemplate } })) load();
  }
  const tryExample = async () => openEditor(await act('/api/quizzes/import', { method: 'POST', body: exampleQuiz(t) }));
  async function play(quiz) {
    setError(null);
    try {
      const data = await api(`/api/quizzes/${quiz.uid}/games`, { method: 'POST' });
      navigate(`/host/${data.gameUid}`);
    } catch (failure) {
      // The editor shows what is missing and where.
      if (failure.code === 'quiz_not_ready') navigate(`/quiz/${quiz.uid}`, { state: { check: true } });
      else setError(failure);
    }
  }
  async function remove(quiz) {
    setDialog(null);
    if (await act(`/api/quizzes/${quiz.uid}`, { method: 'DELETE' })) load();
  }

  const visible = (quizzes ?? []).filter((quiz) => `${quiz.title} ${quiz.description}`.toLowerCase().includes(search.trim().toLowerCase()));
  const mine = visible.filter((quiz) => !quiz.isTemplate);
  const templates = visible.filter((quiz) => quiz.isTemplate);
  const actions = { create, duplicate, play, remove: (quiz) => setDialog({ remove: quiz }) };

  const importButton = <button type="button" className="button quiet" onClick={() => setDialog('import')}>{t('import_json')}</button>;
  const newButton = <button type="button" className="button" onClick={() => create()}>{t('new_quiz')}</button>;

  return (
    <Page className="creator" tools={<AccountMenu />}>
      <div className="title-row">
        <h1>{t('my_quizzes')}</h1>
        {quizzes?.length > 0 && <div className="row">{importButton}{newButton}</div>}
      </div>
      <ErrorText error={error} />

      {quizzes?.length > 0 && (
        <input type="search" className="search" aria-label={t('search')} placeholder={t('search')} value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      {!quizzes && !error && <p className="muted" role="status">{t('loading')}</p>}
      {quizzes?.length === 0 && (
        <div className="empty">
          <h2>{t('empty_title')}</h2>
          <p>{t('empty_text')}</p>
          <div className="row">
            {newButton}
            <button type="button" className="button quiet" onClick={tryExample}>{t('try_example')}</button>
            {importButton}
          </div>
        </div>
      )}
      {quizzes?.length > 0 && visible.length === 0 && <p className="muted">{t('nothing_found')}</p>}

      <ul className="quiz-list">{mine.map((quiz) => <QuizRow key={quiz.uid} quiz={quiz} actions={actions} />)}</ul>
      {templates.length > 0 && (
        <section aria-labelledby="templates">
          <h2 id="templates">{t('templates')}</h2>
          <ul className="quiz-list">{templates.map((quiz) => <QuizRow key={quiz.uid} quiz={quiz} actions={actions} />)}</ul>
        </section>
      )}

      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} onCreated={(quiz) => openEditor({ quiz })} />}
      {dialog?.remove && (
        <ConfirmDialog title={t('delete_quiz_title')} text={t('delete_quiz_text', { title: dialog.remove.title || t('untitled') })}
          action={t('delete_quiz')} onConfirm={() => remove(dialog.remove)} onClose={() => setDialog(null)} />
      )}
    </Page>
  );
}

function QuizRow({ quiz, actions }) {
  const { t, lang } = useI18n();
  return (
    <li className="quiz-row">
      <Link to={`/quiz/${quiz.uid}`} className="quiz-name">
        <strong>{quiz.title || t('untitled')}</strong>
        <span className="muted">
          {t('question_count', { count: quiz.questionCount })} · {new Date(quiz.updatedAt).toLocaleDateString(lang)}
          {quiz.share && <> · {t('share_on')}</>}
        </span>
        {readDraft(quiz.uid) && <span className="unsaved">{t('unsaved_draft')}</span>}
      </Link>
      <div className="row">
        {quiz.isTemplate
          ? <button type="button" className="button small" onClick={() => actions.create({ templateUid: quiz.uid })}>{t('use_template')}</button>
          : <Link className="button quiet small" to={`/quiz/${quiz.uid}/results`}>{t('history')}</Link>}
        <Menu label={t('more')} name={t('more_for', { title: quiz.title || t('untitled') })}>
          <button type="button" onClick={() => actions.duplicate(quiz)}>{t('duplicate')}</button>
          <button type="button" onClick={() => actions.remove(quiz)}>{t('delete')}</button>
        </Menu>
        {quiz.runningGame && <Link className="button small live" to={`/host/${quiz.runningGame}`} title={t('live')}>{t('open_game')}</Link>}
        {!quiz.isTemplate && !quiz.runningGame && <button type="button" className="button small" onClick={() => actions.play(quiz)}>{t('start')}</button>}
      </div>
    </li>
  );
}

function AccountMenu() {
  const { t } = useI18n();
  const user = session.useUser();
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);

  async function deleteAccount() {
    try {
      await api('/api/auth/me', { method: 'DELETE', body: { password } });
      session.clear();
    } catch (failure) {
      setError(failure);
    }
  }

  return (
    <>
      <Menu label={user?.username} className="button quiet small account">
        <button type="button" onClick={() => session.logOut().catch(setError)}>{t('log_out')}</button>
        <button type="button" onClick={() => setDeleting(true)}>{t('delete_account')}</button>
      </Menu>
      {!deleting && <ErrorText error={error} />}
      {deleting && (
        <ConfirmDialog title={t('delete_account')} text={t('delete_account_text')} action={t('delete_account')}
          onConfirm={deleteAccount} onClose={() => { setDeleting(false); setPassword(''); setError(null); }} error={<ErrorText error={error} />}>
          <PasswordField label={t('field_password')} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </ConfirmDialog>
      )}
    </>
  );
}
