import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { resolveAsset } from '../lib/assets';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import Stage3D from '../stage/Stage3D';
import './GalleryWall.css';

const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), [href], [tabindex]:not([tabindex="-1"])';

// A dark room with one photo hung large in the middle and its neighbours dimly
// visible at the edges. Step with the arrows, the keyboard or a swipe; the
// photo "on that side" comes forward, so in Arabic (RTL) the next photo is on
// the left. Escape closes only this wall, never an exhibit room behind it.
//
// With 3D the photo is made of golden tiles that scatter and settle as the next
// one (swirl in src/stage/pictures.js), and the plain photos stay underneath
// for screen readers and for when it can't be drawn.
export default function GalleryWall({ images, startIndex = 0, title, onClose }) {
  const { t } = useTranslation();
  const n = images.length;
  const [idx, setIdx] = useState(Math.min(Math.max(startIndex, 0), n - 1));
  const rootRef = useRef(null);
  const swipeX = useRef(null);
  const swiped = useRef(false);
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  const [showy] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [stage] = useState({ images });
  const live = useRef({ idx, way: 1, pull: 0, side: rtl ? -1 : 1 });
  live.current.idx = idx;

  const step = useCallback((d) => {
    live.current.way = d * (rtl ? -1 : 1);
    live.current.pull = 0;
    setIdx(i => (i + d + n) % n);
  }, [n, rtl]);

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

  const onPointerDown = (e) => { swipeX.current = e.clientX; swiped.current = false; };
  // Pulling at the picture loosens its tiles before it lets go.
  const onPointerMove = (e) => {
    if (swipeX.current === null || n < 2) return;
    const pull = Math.max(-1, Math.min(1, (swipeX.current - e.clientX) / 220));
    live.current.pull = pull * live.current.side;
  };
  const onPointerCancel = () => { swipeX.current = null; live.current.pull = 0; };
  const onPointerUp = (e) => {
    if (swipeX.current === null) return;
    const dx = e.clientX - swipeX.current;
    onPointerCancel();
    if (Math.abs(dx) < 48 || n < 2) return;
    // The click that ends a mouse drag lands on the photo that just moved aside.
    swiped.current = true;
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
      {showy && <Stage3D name="swirl" data={stage} live={live} surface=".gallery-wall" now className="gallery-wall-stage" />}
      <div className="gallery-wall-top">
        <span className="gallery-wall-title serif">{title}</span>
        <button type="button" className="gallery-wall-btn" onClick={onClose} aria-label={t('wall.close')}>×</button>
      </div>

      <div className="gallery-wall-track" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onPointerLeave={onPointerCancel}>
        {images.map((src, k) => {
          const d = offset(k);
          if (Math.abs(d) > 1) return null;
          return (
            <figure
              key={k}
              className={`gallery-wall-photo ${d === 0 ? 'is-current' : 'is-side'}`}
              style={{ '--d': rtl ? -d : d }}
              aria-hidden={d !== 0}
              onClick={d !== 0 ? () => { if (!swiped.current) step(d); } : undefined}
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
