import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { ErrorText } from '../components/ErrorText.jsx';
import { Field } from '../components/Field.jsx';
import { LanguageSwitch } from '../components/LanguageSwitch.jsx';
import { QuestionImage } from '../components/QuestionImage.jsx';
import { ResultBars, letterOf } from '../components/ResultBars.jsx';
import { useI18n } from '../i18n/I18n.jsx';
import { useCountdown } from '../lib/countdown.js';
import { send } from '../lib/http.js';
import { dropTicket, loadTicket, saveTicket } from '../lib/playerToken.js';
import { optionText } from '../lib/quiz.js';
import { useGame } from '../lib/useGame.js';
import '../styles/play.css';

/** The phone. Black and white, one thing at a time. */
export function Play() {
  const { joinCode } = useParams();
  const [ticket, setTicket] = useState(() => loadTicket(joinCode));

  function join(next) {
    saveTicket(joinCode, next);
    setTicket(next);
  }
  function leave() {
    dropTicket(joinCode);
    setTicket(null);
  }
  return (
    <div className="play">
      <LanguageSwitch />
      <main>{ticket ? <Game ticket={ticket} onRefused={leave} /> : <NameForm joinCode={joinCode} onJoined={join} />}</main>
    </div>
  );
}

const Message = ({ title, text }) => <div className="play-message"><h1>{title}</h1>{text && <p>{text}</p>}</div>;

function NameForm({ joinCode, onJoined }) {
  const { t } = useI18n();
  const path = `/api/join/${encodeURIComponent(joinCode)}`;
  const [game, setGame] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    send(path).then(setGame, (failure) => (failure.status === 404 ? setGame({ running: false }) : setError(failure)));
  }, [path]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { playerToken, player } = await send(path, { method: 'POST', body: { name } });
      onJoined({ token: playerToken, name: player.name });
    } catch (failure) {
      if (failure.status === 410) setGame({ running: false });
      setError(failure);
      setBusy(false);
    }
  }

  if (game && !game.running) return <Message title={t('play_closed')} text={t('play_closed_text')} />;
  if (!game) return error ? <ErrorText error={error} /> : <p>{t('loading')}</p>;
  return (
    <form className="play-form" onSubmit={submit}>
      <h1>{game.title}</h1>
      <Field label={t('play_name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} required autoComplete="given-name" enterKeyHint="go" />
      <ErrorText error={error} />
      <button type="submit" className="play-button" disabled={busy || !name.trim()}>{t('play_join')}</button>
      <p className="play-small">{t('play_notice')}</p>
    </form>
  );
}

function Game({ ticket, onRefused }) {
  const { t } = useI18n();
  const getAuth = useMemo(() => async () => ({ role: 'player', token: ticket.token }), [ticket]);
  const { state, online, closed, emit } = useGame(getAuth);

  useEffect(() => { if (closed) onRefused(); }, [closed]);

  if (!state) return <p>{t('loading')}</p>;
  return (
    <>
      {!online && <p className="play-offline" role="status">{t('reconnecting')}</p>}
      {state.phase === 'lobby' && <Message title={t('play_wait', { name: ticket.name })} text={t('play_wait_text')} />}
      {state.phase === 'finished' && <Message title={t('play_done', { name: ticket.name })} text={t('play_done_text')} />}
      {/* A new key for every question, so nothing is left from the previous one. */}
      {state.phase === 'question' && <Vote key={state.question.id} state={state} emit={emit} />}
      {state.phase === 'result' && (
        <>
          <h1 className="play-question">{state.question.title}</h1>
          {state.results.correctId && <Verdict question={state.question} correctId={state.results.correctId} mine={state.yourAnswer} />}
          <ResultBars question={state.question} options={state.results.options} correctId={state.results.correctId} mine={state.yourAnswer ?? []} />
        </>
      )}
    </>
  );
}

/** Right or wrong, for questions that have a right answer. The server tells it only after the time is up. */
function Verdict({ question, correctId, mine }) {
  const { t } = useI18n();
  const isRight = mine?.includes(correctId);
  const index = question.options.findIndex((option) => option.id === correctId);
  return (
    <div className={`verdict ${isRight ? 'right' : ''}`} role="status">
      <strong>{t(!mine ? 'play_no_answer' : isRight ? 'play_right' : 'play_wrong')}</strong>
      {!isRight && <span>{t('play_right_is', { answer: `${letterOf(index)}: ${optionText(question.options[index], t)}` })}</span>}
    </div>
  );
}

function Vote({ state, emit }) {
  const { t } = useI18n();
  const { question } = state;
  const seconds = useCountdown(state);
  const saved = useRef(state.yourAnswer ?? []); // what the server has
  const [chosen, setChosen] = useState(saved.current); // what is on screen
  const [status, setStatus] = useState(null);
  const latest = useRef(0);
  const multiple = question.type === 'multiple';
  const timeUp = seconds === 0;

  // After a lost signal the server tells again what it has. A choice not sent yet stays.
  useEffect(() => {
    if (!state.yourAnswer || status === 'sending') return;
    const untouched = chosen === saved.current;
    saved.current = state.yourAnswer;
    if (untouched) setChosen(state.yourAnswer);
  }, [state]);

  async function submit(optionIds) {
    const attempt = ++latest.current;
    setChosen(optionIds);
    setStatus('sending');
    let result;
    try {
      result = (await emit('answer:submit', { questionId: question.id, optionIds })).status;
    } catch {
      result = 'error';
    }
    const stored = ['accepted', 'updated', 'unchanged'].includes(result);
    if (stored) saved.current = optionIds;
    if (attempt !== latest.current) return; // a newer tap is on its way
    setStatus(result);
    // The screen must not claim a vote the server does not have.
    if (!stored && !multiple) setChosen(saved.current);
    if (result === 'too_late') setChosen(saved.current);
  }

  function tap(id) {
    if (!multiple) return submit([id]);
    setStatus(null);
    // Keep the order of the question, not the order of taps.
    const next = question.options.map((o) => o.id).filter((other) => (other === id ? !chosen.includes(id) : chosen.includes(other)));
    return setChosen(next);
  }

  return (
    <>
      <p className="play-top"><span>{t('host_question_of', { index: state.index + 1, total: state.total })}</span><span role="timer" aria-label={t('seconds_left', { seconds })}>{seconds}</span></p>
      <h1 className="play-question">{question.title}</h1>
      <QuestionImage url={question.imageUrl} />
      <p className="play-small">{t(multiple ? 'play_choose_more' : 'play_choose_one')}</p>
      <div className="play-options">
        {question.options.map((option, i) => (
          <button key={option.id} type="button" aria-pressed={chosen.includes(option.id)} disabled={timeUp} onClick={() => tap(option.id)}>
            <b>{letterOf(i)}</b><span>{optionText(option, t)}</span>
          </button>
        ))}
      </div>
      {/* Always in sight, also when the options need scrolling. */}
      <div className="play-bottom">
        <p className="play-status" role="status">{timeUp && status !== 'too_late' ? t('play_time_up') : status && t(`play_status_${status}`)}</p>
        {multiple && <button type="button" className="play-button" disabled={timeUp || chosen.length === 0} onClick={() => submit(chosen)}>{t('play_send')}</button>}
      </div>
    </>
  );
}
