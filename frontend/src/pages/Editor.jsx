import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Dialog } from '../components/Dialog.jsx';
import { ErrorText } from '../components/ErrorText.jsx';
import { Field } from '../components/Field.jsx';
import { Page } from '../components/Header.jsx';
import { QuestionEditor } from '../components/QuestionEditor.jsx';
import { ShareDialog } from '../components/ShareDialog.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { createAutosave } from '../lib/autosave.js';
import { newQuestion, problemText } from '../lib/quiz.js';
import { NotFound } from './NotFound.jsx';
import '../styles/creator.css';

const STATUS_TEXT = { saving: 'saving', saved: 'saved', unsaved: 'unsaved', invalid: 'unsaved_invalid', conflict: 'unsaved' };

export function Editor() {
  const { t } = useI18n();
  const { uid } = useParams();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(null);
  const [problems, setProblems] = useState([]);
  const [status, setStatus] = useState('saved');
  const [newer, setNewer] = useState(null); // the version that won a conflict
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const revision = useRef(0);
  const autosave = useRef(null);

  function show(data) {
    revision.current = data.quiz.revision;
    setQuiz(data.quiz);
    setProblems(data.problems);
  }

  useEffect(() => {
    let left = false;
    api(`/api/quizzes/${uid}`).then((data) => { if (!left) show(data); }, setError);

    const saver = createAutosave({
      onStatus: (next) => { if (!left) setStatus(next); },
      async save({ title, description, questions }) {
        try {
          const data = await api(`/api/quizzes/${uid}`, { method: 'PUT', body: { revision: revision.current, title, description, questions } });
          // Only these two are taken from the answer. The text on screen may already be newer.
          revision.current = data.quiz.revision;
          if (!left) setProblems(data.problems);
        } catch (failure) {
          if (failure.status === 409 && !left) setNewer(failure.details);
          throw failure;
        }
      },
    });
    autosave.current = saver;

    const warn = (event) => { if (saver.isPending()) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      left = true;
      window.removeEventListener('beforeunload', warn);
      // Leaving the page inside the app: send the last changes at once.
      saver.flush().finally(saver.stop);
    };
  }, [uid]);

  if (error?.status === 404) return <NotFound />;
  if (!quiz) return <Page className="creator"><p className="muted">{error ? <ErrorText error={error} /> : t('loading')}</p></Page>;

  function change(changes) {
    const next = { ...quiz, ...changes };
    setQuiz(next);
    autosave.current.change(next);
  }
  const setQuestions = (questions) => change({ questions });
  function move(index, by) {
    const questions = [...quiz.questions];
    [questions[index], questions[index + by]] = [questions[index + by], questions[index]];
    setQuestions(questions);
  }

  /** Buttons work with the saved version, so save first. */
  async function afterSave(action) {
    setError(null);
    setNotice(null);
    if (!await autosave.current.flush()) return;
    try {
      await action();
    } catch (failure) {
      setError(failure);
    }
  }
  const start = () => afterSave(async () => {
    const { gameUid } = await api(`/api/quizzes/${uid}/games`, { method: 'POST' });
    navigate(`/host/${gameUid}`);
  });
  const saveTemplate = () => afterSave(async () => {
    await api(`/api/quizzes/${uid}/duplicate`, { method: 'POST', body: { asTemplate: true } });
    setNotice('template_saved');
  });
  const exportJson = () => afterSave(async () => {
    const content = await api(`/api/quizzes/${uid}/export`);
    const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `${content.title.trim() || 'quiz'}.json` });
    link.click();
    URL.revokeObjectURL(url);
  });

  function keepMine() {
    revision.current = newer.quiz.revision;
    setNewer(null);
    autosave.current.change(quiz);
  }
  function loadNewer() {
    // Throws away the unsaved change that lost.
    autosave.current.discard();
    show(newer);
    setNewer(null);
  }

  return (
    <Page className="creator">
      <div className="toolbar">
        <Link to="/">{t('back_to_list')}</Link>
        <span className={`status ${status}`} role="status">{t(STATUS_TEXT[status])}</span>
        <div className="row">
          <button type="button" className="button quiet small" onClick={exportJson}>{t('export_json')}</button>
          {!quiz.isTemplate && <button type="button" className="button quiet small" onClick={saveTemplate}>{t('save_template')}</button>}
          <button type="button" className="button quiet small" onClick={() => setSharing(true)}>{t('share')}</button>
          <button type="button" className="button small" onClick={start} disabled={problems.length > 0}>{t('start')}</button>
        </div>
      </div>
      <ErrorText error={error} />
      {notice && <p role="status" className="notice">{t(notice)}</p>}

      <Field className="title" label={t('quiz_title')} value={quiz.title} maxLength={150} onChange={(e) => change({ title: e.target.value })} />
      <Field as="textarea" rows={2} label={t('quiz_description')} value={quiz.description} maxLength={1000} onChange={(e) => change({ description: e.target.value })} />

      {quiz.questions.map((question, index) => (
        <QuestionEditor key={question.id} question={question} number={index + 1} isLast={index === quiz.questions.length - 1}
          onChange={(next) => setQuestions(quiz.questions.map((q) => (q.id === next.id ? next : q)))}
          onMove={(by) => move(index, by)}
          onRemove={() => setQuestions(quiz.questions.filter((q) => q !== question))} />
      ))}
      <button type="button" className="button quiet wide add-question" onClick={() => setQuestions([...quiz.questions, newQuestion()])}>{t('add_question')}</button>

      {problems.length > 0 && (
        <aside className="problems">
          <strong>{t('fix_first')}</strong>
          <ul>{problems.map((problem, i) => <li key={i}>{problemText(problem, t)}</li>)}</ul>
        </aside>
      )}

      {sharing && <ShareDialog quiz={quiz} onClose={() => setSharing(false)} onChange={(changes) => setQuiz((now) => ({ ...now, ...changes }))} />}
      {newer && (
        <Dialog title={t('conflict_title')} dismissable={false}>
          <p>{t('conflict_text')}</p>
          <div className="dialog-actions">
            <button type="button" className="button quiet" onClick={loadNewer}>{t('conflict_load')}</button>
            <button type="button" className="button" onClick={keepMine}>{t('conflict_overwrite')}</button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
