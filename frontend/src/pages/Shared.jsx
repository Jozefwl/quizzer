import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErrorText } from '../components/ErrorText.jsx';
import { Page } from '../components/Header.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { send } from '../lib/http.js';
import { optionText } from '../lib/quiz.js';
import { restore, useUser } from '../lib/session.js';
import { NotFound } from './NotFound.jsx';
import '../styles/creator.css';

export function Shared() {
  const { t } = useI18n();
  const { shareId } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const [quiz, setQuiz] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { send(`/api/shared/${encodeURIComponent(shareId)}`).then((data) => setQuiz(data.quiz), setError); }, [shareId]);

  // Somebody signed in sees the copy button right away, also after opening the link directly.
  useEffect(() => { restore(); }, []);

  async function copy() {
    try {
      const data = await api(`/api/shared/${encodeURIComponent(shareId)}/copy`, { method: 'POST' });
      navigate(`/quiz/${data.quiz.uid}`);
    } catch (failure) {
      setError(failure);
    }
  }

  if (error?.status === 404) return <NotFound title="shared_gone_title" text="shared_gone_text" />;
  if (!quiz) return <Page className="reading"><p>{error ? <ErrorText error={error} /> : t('loading')}</p></Page>;

  return (
    <Page className="reading shared">
      <p className="muted">{t('shared_label')} · {t('question_count', { count: quiz.questions.length })}</p>
      <h1>{quiz.title || t('untitled')}</h1>
      {quiz.description && <p className="lead">{quiz.description}</p>}
      {user
        ? <button type="button" className="button" onClick={copy}>{t('shared_copy')}</button>
        : <Link className="button" to={`/?next=/shared/${shareId}`}>{t('shared_sign_in')}</Link>}
      <ErrorText error={error} />
      <ol className="shared-questions">
        {quiz.questions.map((question) => (
          <li key={question.id}>
            <h2>{question.title}</h2>
            {question.imageUrl && <img className="image-preview" src={question.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" />}
            <ul>{question.options.map((option) => <li key={option.id}>{optionText(option, t)}</li>)}</ul>
          </li>
        ))}
      </ol>
    </Page>
  );
}
