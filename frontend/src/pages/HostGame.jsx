import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ConfirmDialog } from '../components/Dialog.jsx';
import { ErrorText } from '../components/ErrorText.jsx';
import { Footer } from '../components/Footer.jsx';
import { Header } from '../components/Header.jsx';
import { Icon } from '../components/Icon.jsx';
import { Overview } from '../components/Overview.jsx';
import { QrCode } from '../components/QrCode.jsx';
import { ResultBars, letterOf } from '../components/ResultBars.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { useCountdown } from '../lib/countdown.js';
import { optionText } from '../lib/quiz.js';
import { getFreshToken } from '../lib/session.js';
import { useGame } from '../lib/useGame.js';
import { NotFound } from './NotFound.jsx';
import '../styles/host.css';

/** The big screen. The game itself runs on the server, this page only shows it and sends commands. */
export function HostGame() {
  const { t } = useI18n();
  const { gameUid } = useParams();
  const getAuth = useCallback(async () => ({ role: 'host', gameUid, token: await getFreshToken() }), [gameUid]);
  const { state, progress, online, closed, emit } = useGame(getAuth);
  const seconds = useCountdown(state);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState(null);

  if (closed) return <NotFound />;
  if (!state) return <p className="center muted">{t('loading')}</p>;

  const { phase, question, index, total } = state;
  // Progress of an earlier question may come late, so it must match the one on screen.
  const live = progress?.index === index ? { ...state, ...progress } : state;
  const joinUrl = `${location.origin}/play/${state.joinCode}`;

  async function command(event, payload) {
    setError(null);
    try {
      if (!(await emit(event, payload)).ok) setError({ code: 'server_error' });
    } catch {
      setError({ code: 'network' });
    }
  }

  const status = <>{!online && <p className="reconnecting" role="status">{t('reconnecting')}</p>}<ErrorText error={error} /></>;

  if (phase === 'finished') {
    return (
      <div className="page host-end">
        <Header />
        <main>
          <p className="muted">{state.title}</p>
          <h1>{t('finished_title')}</h1>
          <Overview items={state.overview ?? []} />
          <Link className="button quiet" to="/">{t('back_to_list')}</Link>
        </main>
        <Footer />
      </div>
    );
  }

  const controls = (
    <div className="host-controls">
      {phase !== 'lobby' && (
        <button type="button" className="button" onClick={() => command('host:skip', { phase, index })}>{t(phase === 'question' ? 'skip_voting' : 'skip_result')}</button>
      )}
      <button type="button" className="button quiet" onClick={() => setEnding(true)}>{t('end_game')}</button>
      <button type="button" className="icon-button" aria-label={t('fullscreen')} title={t('fullscreen')}
        onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Icon name="expand" /></button>
    </div>
  );
  const dialog = ending && (
    <ConfirmDialog title={t('end_game_title')} text={t('end_game_text')} action={t('end_game')}
      onClose={() => setEnding(false)} onConfirm={() => { setEnding(false); command('host:end'); }} />
  );

  if (phase === 'lobby') {
    return (
      <div className="host lobby">
        <Header />
        <main>
          <section className="lobby-text">
            <p className="muted">{state.title}</p>
            <h1>{t('join_title')}</h1>
            <p className="lead">{t('join_or', { url: joinUrl.replace(/^https?:\/\//, '') })}</p>
            {status}
            <div className="people">
              <strong>{live.players.length ? t('people_here', { count: live.players.length }) : t('waiting_people')}</strong>
              <div className="names">{live.players.map((name) => <span key={name}>{name}</span>)}</div>
            </div>
            <div className="row">
              <button type="button" className="button begin" onClick={() => command('host:start')}>{t('begin')}</button>
              {controls}
            </div>
          </section>
          <QrCode url={joinUrl} />
        </main>
        {dialog}
      </div>
    );
  }

  const length = phase === 'question' ? question.answerSeconds : question.resultSeconds;
  return (
    <div className="host playing">
      {/* Restarts with every phase, the key makes React build it again. */}
      <div className="time-line" aria-hidden="true"><i key={`${phase}${index}`} style={{ transform: `scaleX(${seconds / length})` }} /></div>
      <header className="host-top">
        <span>{t('host_question_of', { index: index + 1, total })}</span>
        {phase === 'question'
          ? <span className={`clock ${seconds <= 5 ? 'hurry' : ''}`} role="timer" aria-label={t('seconds_left', { seconds })}>{seconds}</span>
          : <span className="muted">{t('next_in', { seconds })}</span>}
      </header>
      <main key={`${phase}${index}`}>
        <h1 className={question.title.length > 90 ? 'long' : ''}>{question.title}</h1>
        <div className={question.imageUrl ? 'with-image' : ''}>
          {question.imageUrl && <img className="question-image" src={question.imageUrl} alt="" referrerPolicy="no-referrer" />}
          {phase === 'question' ? (
            <ul className="choices">
              {question.options.map((option, i) => <li key={option.id}><b>{letterOf(i)}</b><span>{optionText(option, t)}</span></li>)}
            </ul>
          ) : <ResultBars question={question} options={state.results.options} />}
        </div>
        {status}
      </main>
      <footer className="host-bottom">
        <strong>{t('host_answered', { answered: live.answered, connected: live.connected })}</strong>
        {controls}
        <QrCode url={joinUrl} />
      </footer>
      {dialog}
    </div>
  );
}
