import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorText } from '../components/ErrorText.jsx';
import { Page } from '../components/Header.jsx';
import { Overview } from '../components/Overview.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { api } from '../lib/api.js';
import { NotFound } from './NotFound.jsx';
import '../styles/host.css';
import '../styles/creator.css';

function useData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api(path).then(setData, setError); }, [path]);
  return { data, error };
}
const formatDate = (iso, lang) => new Date(iso).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });

/** All games played with one quiz. */
export function History() {
  const { t, lang } = useI18n();
  const { uid } = useParams();
  const { data, error } = useData(`/api/quizzes/${uid}/games`);
  if (error?.status === 404) return <NotFound />;
  return (
    <Page className="creator">
      <Link to="/">{t('back_to_list')}</Link>
      <h1>{t('history')}</h1>
      <ErrorText error={error} />
      {data?.games.length === 0 && <p className="lead">{t('history_empty')}</p>}
      <ul className="quiz-list">
        {data?.games.map((game) => (
          <li className="quiz-row" key={game.uid}>
            <Link className="quiz-name" to={game.quizRunning ? `/host/${game.uid}` : `/results/${game.uid}`}>
              <strong>{formatDate(game.startedAt, lang)}</strong>
              <span className="muted">{t('history_people', { count: game.players })}{game.quizRunning && <> · {t('live')}</>}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}

/** The final overview of one finished game. */
export function GameResults() {
  const { t, lang } = useI18n();
  const { gameUid } = useParams();
  const { data, error } = useData(`/api/games/${gameUid}/results`);
  if (error?.status === 404) return <NotFound />;
  return (
    <Page className="host-end">
      <ErrorText error={error} />
      {data && (
        <>
          <p className="muted">{formatDate(data.game.startedAt, lang)} · {t('history_people', { count: data.game.players })}</p>
          <h1>{data.game.title}</h1>
          <Overview items={data.overview} />
        </>
      )}
      <Link className="button quiet" to="/">{t('back_to_list')}</Link>
    </Page>
  );
}
