import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../i18n/I18n.jsx';
import { Icon } from './Icon.jsx';

/** Modal window. The browser's own <dialog> keeps the focus inside and closes on Escape. */
export function Dialog({ title, onClose, children, dismissable = true }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (dismissable) onClose(); }}>
      <div className="dialog-head">
        <h2 id={titleId}>{title}</h2>
        {dismissable && <button type="button" className="icon-button" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>}
      </div>
      {children}
    </dialog>
  );
}

/** "Are you sure?" The action may be async. Children can add a field, for example a password. */
export function ConfirmDialog({ title, text, action, onConfirm, onClose, error, children }) {
  const { t } = useI18n();
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onConfirm(); }}>
        <p>{text}</p>
        {children}
        {error}
        <div className="dialog-actions">
          <button type="button" className="button quiet" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="button danger">{action}</button>
        </div>
      </form>
    </Dialog>
  );
}
