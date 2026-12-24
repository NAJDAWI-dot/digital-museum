import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { photo } from '../lib/assets';
import Stage3D from '../stage/Stage3D';
import { has3D } from '../stage/gate';
import { canPlayFilm } from '../film/gate';
import Over from './Over';
import { enterRoom } from './rooms';
import './Bench.css';

// What each does and why it is there comes from the exhibit's own report.
const PARTS = ['blade', 'sensors', 'line', 'brain', 'drivers', 'motors', 'wheels', 'battery', 'body'];
const SUMO = 'p1782930214093';

/* The robot on the workbench: drag to turn it, tap a part to see what it does. */
export default function Bench({ onClose }) {
  const { t } = useTranslation();
  const { projects } = useMuseum();
  const [part, setPart] = useState(null);
  const [apart, setApart] = useState(0.55);
  const [solid] = useState(has3D);
  const [drives] = useState(canPlayFilm);
  const live = useRef({ part: null, apart: 0.55 });
  live.current.part = part;
  live.current.apart = apart;
  const pick = (key) => setPart(p => (p === key ? null : key));
  const cover = projects.find(p => p.id === SUMO)?.coverImage;

  return (
    <Over label={t('bench.title')} className="bench" onClose={onClose}>
      <div className="bench-stage">
        {solid
          ? <Stage3D name="bench" live={live} drag="free" now label={t('bench.stage')} onPick={pick} />
          : cover && <img {...photo(cover, '60vw')} alt={t('bench.stage')} />}
      </div>
      <div className="over-top bench-top">
        <h2 className="serif">{t('bench.title')}</h2>
        {drives && <button type="button" className="over-btn" onClick={() => enterRoom('drive')}>{t('drive.open')}</button>}
        <button type="button" className="over-btn over-btn--round" onClick={onClose} aria-label={t('bench.close')}>×</button>
      </div>

      <div className="bench-side">
        <div className="bench-card" aria-live="polite">
          {part ? (
            <>
              <h3 className="serif">{t(`bench.parts.${part}.title`)}</h3>
              <p>{t(`bench.parts.${part}.does`)}</p>
              <p className="bench-why"><b>{t('bench.why')}</b> {t(`bench.parts.${part}.why`)}</p>
            </>
          ) : <p>{t(solid ? 'bench.intro' : 'bench.introFlat')}</p>}
        </div>
        <ul className="bench-parts" aria-label={t('bench.list')}>
          {PARTS.map(key => (
            <li key={key}><button type="button" className="over-btn" aria-pressed={part === key} onClick={() => pick(key)}>{t(`bench.parts.${key}.name`)}</button></li>
          ))}
        </ul>
        {solid && (
          <label className="bench-slide">
            <span>{t('bench.together')}</span>
            <input type="range" min="0" max="1" step="0.01" value={apart} aria-label={t('bench.slider')} onChange={e => setApart(Number(e.target.value))} />
            <span>{t('bench.apart')}</span>
          </label>
        )}
      </div>
    </Over>
  );
}
