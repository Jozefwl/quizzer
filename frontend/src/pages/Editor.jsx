import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Dialog } from '../components/Dialog.jsx';
import { ErrorText } from '../components/ErrorText.jsx';
import { Field } from '../components/Field.jsx';
import { Page } from '../components/Header.jsx';
import { Icon } from '../components/Icon.jsx';
import { Menu } from '../components/Menu.jsx';
import { QuestionEditor } from '../components/QuestionEditor.jsx';
import { QuestionFilter } from '../components/QuestionFilter.jsx';
import { ShareDialog } from '../components/ShareDialog.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { createAutosave } from '../lib/autosave.js';
import { contentOf, dropDraft, keepDraft, lastSave, readDraft, sameContent, setLeaving } from '../lib/drafts.js';
import { NO_FILTER, fitsFilter, newQuestion, problemText } from '../lib/quiz.js';
import { NotFound } from './NotFound.jsx';
import '../styles/creator.css';

const STATUS_TEXT = { saving: 'saving', saved: 'saved', unsaved: 'unsaved', invalid: 'unsaved_invalid', conflict: 'unsaved' };

/** Put the cursor where the problem can be fixed. The browser scrolls there by itself. */
function goTo({ question, code }, questions) {
  if (!question) {
    document.querySelector(code === 'no_questions' ? '.add-question' : '.field.title input')?.focus();
    return;
  }
  const section = document.getElementById(`question-${questions[question - 1]?.id}`);
  const fields = [...(section?.querySelectorAll('.option .field input') ?? [])];
  const target = {
    bad_image: section?.querySelector('input[type=url]'),
    bad_answer_seconds: section?.querySelectorAll('.times input')[0],
    bad_result_seconds: section?.querySelectorAll('.times input')[1],
    no_correct_option: section?.querySelector('.right-mark input'),
    empty_option: fields.find((field) => !field.value.trim()),
  }[code];
  (target ?? section?.querySelector('textarea'))?.focus();
}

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
  // True after somebody tried to start. Before that, nobody wants to see mistakes in a half-written question.
  const [checked, setChecked] = useState(Boolean(useLocation().state?.check));
  const [jump, setJump] = useState(checked ? 'first' : null); // a problem to go to after the next render
  const [filter, setFilter] = useState(NO_FILTER);
  // Which questions the filter let through (ids), null means all. Decided when the filter changes,
  // not while typing, so a question does not vanish under somebody's hands.
  const [shown, setShown] = useState(null);
  const [removed, setRemoved] = useState(null); // { question, index } for the undo button
  const latestProblems = useRef([]); // the same as `problems`, but known before the next render
  const revision = useRef(0);
  const autosave = useRef(null);

  function show(data) {
    revision.current = data.quiz.revision;
    setQuiz(data.quiz);
    latestProblems.current = data.problems;
    setProblems(data.problems);
  }

  useEffect(() => {
    let left = false;
    const saver = createAutosave({
      onStatus(next) {
        if (next === 'saved') dropDraft(uid);
        if (!left) setStatus(next);
      },
      async save(content) {
        const accept = (data) => {
          // Only these two are taken from the answer. The text on screen may already be newer.
          revision.current = data.quiz.revision;
          const waiting = readDraft(uid);
          if (waiting) keepDraft(uid, revision.current, waiting);
          latestProblems.current = data.problems;
          if (!left) setProblems(data.problems);
        };
        try {
          accept(await api(`/api/quizzes/${uid}`, { method: 'PUT', body: { revision: revision.current, ...contentOf(content) } }));
        } catch (failure) {
          if (failure.status !== 409) throw failure;
          // The earlier try got through and only its reply was lost.
          if (sameContent(failure.details.quiz, content)) return accept(failure.details);
          if (!left) setNewer(failure.details);
          throw failure;
        }
      },
    });
    autosave.current = saver;

    /** Open the quiz, and go on with a change that did not reach the server last time. */
    function open(data) {
      if (left) return;
      show(data);
      const draft = readDraft(uid);
      if (!draft) return;
      if (sameContent(draft, data.quiz)) {
        dropDraft(uid);
        return;
      }
      const mine = { ...data.quiz, ...contentOf(draft) };
      setQuiz(mine);
      if (draft.revision === data.quiz.revision) {
        saver.change(mine);
      } else {
        setStatus('conflict');
        setNewer(data);
      }
    }
    lastSave().then(() => api(`/api/quizzes/${uid}`)).then(open, setError);

    const warn = (event) => { if (saver.isPending()) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      left = true;
      window.removeEventListener('beforeunload', warn);
      // Leaving the page inside the app: send the last changes at once. If that fails, the draft stays.
      setLeaving(saver.flush().finally(saver.stop));
    };
  }, [uid]);

  useEffect(() => {
    if (!jump || !quiz) return;
    const target = jump === 'first' ? problems[0] : jump;
    if (target) goTo(target, quiz.questions);
    setJump(null);
  }, [jump, quiz, problems]);

  if (error?.status === 404) return <NotFound />;
  if (!quiz) return <Page className="creator"><p className="muted">{error ? <ErrorText error={error} /> : t('loading')}</p></Page>;

  function change(changes) {
    const next = { ...quiz, ...changes };
    setQuiz(next);
    keepDraft(uid, revision.current, next);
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
  function applyFilter(next) {
    setFilter(next);
    const broken = new Set(problems.map((problem) => problem.question));
    const active = next.text.trim() || next.kind !== 'all';
    setShown(active ? new Set(quiz.questions.filter((q, i) => fitsFilter(q, broken.has(i + 1), next)).map((q) => q.id)) : null);
  }
  /** Go to a problem, also when the filter hides its question. */
  function goToProblem(problem) {
    applyFilter(NO_FILTER);
    setJump(problem);
  }
  function addQuestion() {
    setQuestions([...quiz.questions, newQuestion()]);
    goToProblem({ question: quiz.questions.length + 1, code: 'no_question_title' });
  }
  function removeQuestion(index) {
    setRemoved({ question: quiz.questions[index], index });
    setQuestions(quiz.questions.filter((_, i) => i !== index));
  }
  function undoRemove() {
    setQuestions(quiz.questions.toSpliced(removed.index, 0, removed.question));
    if (shown) setShown(new Set([...shown, removed.question.id]));
    setRemoved(null);
  }
  const start = () => afterSave(async () => {
    if (latestProblems.current.length) {
      setChecked(true);
      goToProblem('first');
      return;
    }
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
    setFilter(NO_FILTER);
    setShown(null);
    setNewer(null);
  }

  return (
    <Page className="creator">
      <div className="toolbar">
        <Link to="/">{t('back_to_list')}</Link>
        <span className={`status ${status}`} role="status">{t(STATUS_TEXT[status])}</span>
        <div className="row">
          <Menu label={t('more')}>
            {!quiz.isTemplate && <button type="button" onClick={saveTemplate}>{t('save_template')}</button>}
            <button type="button" onClick={exportJson}>{t('export_json')}</button>
          </Menu>
          <button type="button" className="button quiet small" onClick={() => setSharing(true)}>{t('share')}</button>
          <button type="button" className="button small" onClick={start}>{t('start')}</button>
        </div>
      </div>
      <ErrorText error={error} />
      {notice && <p role="status" className="notice">{t(notice)}</p>}

      <Field className="title" label={t('quiz_title')} value={quiz.title} maxLength={150} onChange={(e) => change({ title: e.target.value })} />
      <Field as="textarea" rows={2} label={t('quiz_description')} value={quiz.description} maxLength={1000} onChange={(e) => change({ description: e.target.value })} />

      {quiz.questions.length > 1 && (
        <QuestionFilter questions={quiz.questions} broken={new Set(problems.map((p) => p.question).filter(Boolean)).size} filter={filter}
          shown={shown && quiz.questions.filter((q) => shown.has(q.id)).length} onChange={applyFilter} />
      )}
      {quiz.questions.map((question, index) => (!shown || shown.has(question.id)) && (
        <QuestionEditor key={question.id} question={question} number={index + 1} canMove={!shown} isLast={index === quiz.questions.length - 1}
          mistakes={checked ? problems.filter((p) => p.question === index + 1).map((p) => p.code) : []}
          onChange={(next) => setQuestions(quiz.questions.map((q) => (q.id === next.id ? next : q)))}
          onMove={(by) => move(index, by)}
          onRemove={() => removeQuestion(index)} />
      ))}
      <button type="button" className="button quiet wide add-question" onClick={addQuestion}>{t('add_question')}</button>

      {problems.length > 0 && (
        <aside className="problems">
          <strong>{t('fix_first')}</strong>
          <ul>{problems.map((problem, i) => <li key={i}><button type="button" className="link-button" onClick={() => goToProblem(problem)}>{problemText(problem, t)}</button></li>)}</ul>
        </aside>
      )}

      {removed && (
        <div className="undo" role="status">
          {t('question_deleted', { number: removed.index + 1 })}
          <button type="button" className="link-button" onClick={undoRemove}>{t('undo')}</button>
          <button type="button" className="icon-button" aria-label={t('close')} onClick={() => setRemoved(null)}><Icon name="close" /></button>
        </div>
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
