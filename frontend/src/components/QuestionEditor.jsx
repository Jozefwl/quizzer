import { useState } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { MAX_OPTIONS, MIN_OPTIONS, QUESTION_TYPES, isHttpsUrl, newOption, withType } from '../lib/quiz.js';
import { Field } from './Field.jsx';
import { Icon } from './Icon.jsx';

/** One question in the editor. It never keeps its own copy, every change goes up through onChange. */
export function QuestionEditor({ question, number, isLast, canMove, mistakes, onChange, onMove, onRemove }) {
  const { t } = useI18n();
  const [wantsImage, setWantsImage] = useState(false);
  const set = (changes) => onChange({ ...question, ...changes });
  const setOption = (id, text) => set({ options: question.options.map((o) => (o.id === id ? { ...o, text } : o)) });
  // An empty number field is saved as null, so a person can delete "20" and type "45".
  const setNumber = (name) => (e) => set({ [name]: e.target.value === '' ? null : Number(e.target.value) });

  return (
    <section className="question" id={`question-${question.id}`} aria-label={t('question_number', { number })}>
      <div className="question-head">
        <span className="question-number">{number}</span>
        <div className="types" role="radiogroup" aria-label={t('type')}>
          {QUESTION_TYPES.map((type) => (
            <label key={type}>
              <input type="radio" name={`type-${question.id}`} checked={question.type === type} onChange={() => onChange(withType(question, type))} />
              <span>{t(`type_${type}`)}</span>
            </label>
          ))}
        </div>
        <div className="question-tools">
          {canMove && (
            <>
              <button type="button" className="icon-button" disabled={number === 1} onClick={() => onMove(-1)} aria-label={t('move_up', { number })}><Icon name="up" /></button>
              <button type="button" className="icon-button" disabled={isLast} onClick={() => onMove(1)} aria-label={t('move_down', { number })}><Icon name="down" /></button>
            </>
          )}
          <button type="button" className="icon-button" onClick={onRemove} aria-label={t('delete_question', { number })}><Icon name="trash" /></button>
        </div>
      </div>

      {mistakes.length > 0 && <div role="alert" className="error"><ul>{mistakes.map((code) => <li key={code}>{t(`problem_${code}`)}</li>)}</ul></div>}
      <Field as="textarea" rows={2} className="big" label={t('question_title')} value={question.title} maxLength={300} onChange={(e) => set({ title: e.target.value })} />
      {wantsImage || question.imageUrl
        ? <Field label={t('image_link')} type="url" placeholder="https://" autoFocus={wantsImage} value={question.imageUrl} maxLength={2000}
            onChange={(e) => { setWantsImage(true); set({ imageUrl: e.target.value.trim() }); }} />
        : <button type="button" className="button quiet small add-image" onClick={() => setWantsImage(true)}>{t('add_image')}</button>}
      {isHttpsUrl(question.imageUrl) && <img className="image-preview" src={question.imageUrl} alt={t('image_preview')} referrerPolicy="no-referrer" />}

      {question.type === 'yesno' ? (
        <p className="fixed-options"><span>{t('yes')}</span><span>{t('no')}</span></p>
      ) : (
        <div className="options">
          {question.type === 'correct' && <p className="right-hint muted">{t('mark_right_hint')}</p>}
          {question.options.map((option, i) => (
            <div className="option" key={option.id}>
              {question.type === 'correct' && (
                <label className="right-mark" title={t('mark_right', { number: i + 1 })}>
                  <input type="radio" name={`right-${question.id}`} aria-label={t('mark_right', { number: i + 1 })}
                    checked={question.correctId === option.id} onChange={() => set({ correctId: option.id })} />
                  <span><Icon name="check" /></span>
                </label>
              )}
              <Field label={t('option_number', { number: i + 1 })} value={option.text} maxLength={200} onChange={(e) => setOption(option.id, e.target.value)} />
              {question.options.length > MIN_OPTIONS && (
                <button type="button" className="icon-button" onClick={() => set({ options: question.options.filter((o) => o !== option) })} aria-label={t('remove_option', { number: i + 1 })}><Icon name="close" /></button>
              )}
            </div>
          ))}
          {question.options.length < MAX_OPTIONS && (
            <button type="button" className="button quiet small" onClick={() => set({ options: [...question.options, newOption()] })}>{t('add_option')}</button>
          )}
        </div>
      )}

      <div className="row times">
        <Field label={t('answer_seconds')} type="number" min={5} max={600} value={question.answerSeconds ?? ''} onChange={setNumber('answerSeconds')} />
        <Field label={t('result_seconds')} type="number" min={3} max={120} value={question.resultSeconds ?? ''} onChange={setNumber('resultSeconds')} />
      </div>
    </section>
  );
}
