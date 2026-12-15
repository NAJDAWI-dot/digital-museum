import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { resolveAsset } from '../lib/assets';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import './GalleryWall.css';

const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), [href], [tabindex]:not([tabindex="-1"])';

// A dark room with one photo hung large in the middle and its neighbours dimly
// visible at the edges. Step with the arrows, the keyboard or a swipe; the
// photo "on that side" comes forward, so in Arabic (RTL) the next photo is on
// the left. Escape closes only this wall, never an exhibit room behind it.
export default function GalleryWall({ images, startIndex = 0, title, onClose }) {
  const { t } = useTranslation();
  const n = images.length;
  const [idx, setIdx] = useState(Math.min(Math.max(startIndex, 0), n - 1));
  const rootRef = useRef(null);
  const swipeX = useRef(null);
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  const step = useCallback((d) => setIdx(i => (i + d + n) % n), [n]);

  // Focus in, scroll locked, focus back to the opener on the way out.
  useEffect(() => {
    const opener = document.activeElement;
    rootRef.current?.focus();
    lockScroll();
    return () => {
      unlockScroll();
      if (opener && opener.isConnected) opener.focus?.();
    };
  }, []);

  // Capture phase + stopImmediatePropagation: an exhibit room listening on
  // window must not also react to these keys while the wall is open.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); onClose(); return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.stopImmediatePropagation(); e.preventDefault();
        const towardEnd = e.key === 'ArrowRight' ? !rtl : rtl;
        if (n > 1) step(towardEnd ? 1 : -1);
        return;
      }
      if (e.key === 'Tab') {
        const items = [...(rootRef.current?.querySelectorAll(FOCUSABLE) || [])];
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === rootRef.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [n, onClose, rtl, step]);

  const onPointerDown = (e) => { swipeX.current = e.clientX; };
  const onPointerUp = (e) => {
    if (swipeX.current === null) return;
    const dx = e.clientX - swipeX.current;
    swipeX.current = null;
    if (Math.abs(dx) < 48 || n < 2) return;
    // Dragging the picture leftwards brings in the one on the right.
    const towardEnd = dx < 0 ? !rtl : rtl;
    step(towardEnd ? 1 : -1);
  };

  // Signed distance from the current photo, wrapped so neighbours sit beside it.
  const offset = (k) => {
    let d = k - idx;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };

  return (
    <motion.div
      className="gallery-wall"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      ref={rootRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="gallery-wall-top">
        <span className="gallery-wall-title serif">{title}</span>
        <button type="button" className="gallery-wall-btn" onClick={onClose} aria-label={t('wall.close')}>×</button>
      </div>

      <div className="gallery-wall-track" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        {images.map((src, k) => {
          const d = offset(k);
          if (Math.abs(d) > 1) return null;
          return (
            <figure
              key={k}
              className={`gallery-wall-photo ${d === 0 ? 'is-current' : 'is-side'}`}
              style={{ '--d': rtl ? -d : d }}
              aria-hidden={d !== 0}
              onClick={d !== 0 ? () => step(d) : undefined}
            >
              <span className="gallery-wall-mat">
                <img
                  src={resolveAsset(src)}
                  alt={d === 0 ? `${title} — ${t('wall.photo', { n: k + 1 })}` : ''}
                  draggable="false"
                  decoding="async"
                />
              </span>
            </figure>
          );
        })}
      </div>

      <div className="gallery-wall-foot">
        <button type="button" className="gallery-wall-btn gallery-wall-arrow" onClick={() => step(-1)} aria-label={t('wall.prev')} disabled={n < 2}>‹</button>
        <p className="gallery-wall-caption">
          <span className="serif">{title} · {t('wall.photo', { n: idx + 1 })}</span>
          <span className="gallery-wall-count mono">{idx + 1} / {n}</span>
        </p>
        <button type="button" className="gallery-wall-btn gallery-wall-arrow" onClick={() => step(1)} aria-label={t('wall.next')} disabled={n < 2}>›</button>
      </div>
    </motion.div>
  );
}
