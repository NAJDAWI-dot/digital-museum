import React, { useEffect, useRef } from 'react';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import './Over.css';

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A room over the whole page: takes the focus and gives it back, keeps Tab
 *  inside, holds the page still, and closes on Escape without closing anything
 *  behind it. onKey sees every other key first; return true to keep it. */
export default function Over({ label, className = '', onClose, onKey, children }) {
  const ref = useRef(null);
  const live = useRef({});
  live.current = { onClose, onKey };

  useEffect(() => {
    const opener = document.activeElement;
    lockScroll();
    ref.current.focus({ preventScroll: true });
    return () => {
      unlockScroll();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const listen = (e) => {
      const keep = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (live.current.onKey?.(e)) { keep(); return; }
      if (e.type !== 'keydown') return;
      if (e.key === 'Escape') { keep(); live.current.onClose(); return; }
      // Rooms behind also listen for the arrows.
      if (e.key.startsWith('Arrow')) { e.stopImmediatePropagation(); return; }
      if (e.key !== 'Tab') return;
      const all = [...ref.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!all.length) { keep(); return; }
      const at = document.activeElement;
      const out = !ref.current.contains(at) || at === ref.current;
      if (e.shiftKey && (at === all[0] || out)) { keep(); all.at(-1).focus(); }
      else if (!e.shiftKey && (at === all.at(-1) || out)) { keep(); all[0].focus(); }
    };
    window.addEventListener('keydown', listen, true);
    window.addEventListener('keyup', listen, true);
    return () => {
      window.removeEventListener('keydown', listen, true);
      window.removeEventListener('keyup', listen, true);
    };
  }, []);

  return (
    <div ref={ref} className={`over ${className}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} data-lenis-prevent="true">
      {children}
    </div>
  );
}
