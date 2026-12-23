import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import Stage3D from '../stage/Stage3D';
import { has3D } from '../stage/gate';
import './Showroom.css';

// Exhibits with a real 3D model of their own; the rest show their pictures.
const MODELS = { p1782930214093: 'robot', p1783455970646: 'vaccine' };
function standFor(p, i) {
  if (MODELS[p.id]) return MODELS[p.id];
  if (p.category !== 'Web Application') return 'photo';
  if (/kiosk|iphone|android/i.test(`${p.description} ${p.longDescription}`)) return 'kiosk';
  return i % 2 ? 'laptop' : 'monitor';
}

/* The whole collection on stands, side by side: drag, step, or tap one to open it. */
export default function Showroom() {
  const { projects, setViewingProject } = useMuseum();
  const { t, i18n } = useTranslation();
  const shown = useMemo(() => projects.filter(p => MODELS[p.id] || p.coverImage), [projects]);
  const items = useMemo(() => shown.map((p, i) => ({ id: p.id, title: p.title, kind: standFor(p, i), src: p.coverImage })), [shown]);
  const start = Math.max(0, items.findIndex(i => i.kind === 'robot'));
  const [at, setAt] = useState(start);
  const live = useRef({ at: start });
  if (!has3D() || items.length === 0) return null;

  const go = (i) => {
    const next = Math.min(items.length - 1, Math.max(0, i));
    live.current.at = next;
    setAt(next);
  };
  live.current.onAt = go;
  const now = shown[Math.min(at, shown.length - 1)];
  const [back, on] = i18n.dir() === 'rtl' ? ['→', '←'] : ['←', '→'];

  return (
    <div className="showroom" role="group" aria-label={t('stage.showroom')}>
      <div className="showroom-stage" data-cursor-label={t('stage.drag')}>
        <Stage3D
          key={`${i18n.dir()}${items.map(i => i.id + i.src?.length).join()}`}
          name="showroom" data={{ items, rtl: i18n.dir() === 'rtl' }} live={live} drag
          onPick={(i) => (i === live.current.at ? setViewingProject(shown[i]) : go(i))}
        />
      </div>
      <div className="showroom-bar">
        <button type="button" className="showroom-step" onClick={() => go(at - 1)} disabled={at === 0} aria-label={t('stage.prev')}>{back}</button>
        <div className="showroom-now" aria-live="polite">
          <span className="showroom-count mono">{String(at + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}</span>
          <h3 className="showroom-title serif"><bdi>{now.title}</bdi></h3>
          <button type="button" className="showroom-open mono" onClick={() => setViewingProject(now)}>{t('stage.open')}</button>
        </div>
        <button type="button" className="showroom-step" onClick={() => go(at + 1)} disabled={at === items.length - 1} aria-label={t('stage.next')}>{on}</button>
      </div>
    </div>
  );
}
