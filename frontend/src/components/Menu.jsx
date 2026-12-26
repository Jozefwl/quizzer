import { useEffect, useRef, useState } from 'react';

/** Button with less used actions behind it. Closes after a choice, by Escape and by a click elsewhere. */
export function Menu({ label, name, className = 'button quiet small', children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (!box.current.contains(event.target)) setOpen(false); };
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      opener.current.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu" ref={box}>
      <button type="button" ref={opener} className={className} aria-expanded={open} aria-label={name} onClick={() => setOpen(!open)}>
        <span className="menu-label">{label}</span><span className="menu-arrow" aria-hidden="true" />
      </button>
      {open && <div className="menu-items" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}
