import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { photoAt } from '../lib/assets';
import { keepLight, prefersCalm, wantsLight } from '../film/gate';
import { createSound } from '../film/sound';
import { createArena } from '../drive/arena';
import Over from './Over';
import { enterRoom } from './rooms';
import './Drive.css';

const WINS = 2;
// By place on the keyboard, so W A S D work whatever language it types in.
const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
const REACH = 62; // how far the thumb moves for full speed, in pixels

/* Robot 311 in the visitor's hands: best of three against the rival. */
export default function Drive({ onClose }) {
  const { t, i18n } = useTranslation();
  const { projects } = useMuseum();
  const [calm] = useState(prefersCalm);
  const [light, setLight] = useState(wantsLight);
  // load → ready → count → fight → won | lost → count … → done
  const [phase, setPhase] = useState('load');
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [score, setScore] = useState({ us: 0, rival: 0 });
  const [count, setCount] = useState(3);
  const [sound, setSound] = useState(false);
  const viewRef = useRef(null);
  const stickRef = useRef(null);
  const arena = useRef(null);
  const track = useRef(null);
  const held = useRef(new Set());
  const round = score.us + score.rival;

  // ---------- the picture ----------
  const [frames] = useState(() => projects.filter(p => p.coverImage).slice(0, 8).map(p => ({ src: photoAt(p.coverImage, 960), title: p.title })));
  useEffect(() => {
    const abort = new AbortController();
    const music = createSound(0);
    track.current = music;
    const giveUp = () => { if (!abort.signal.aborted) setFailed(true); };
    let made;
    setPhase('load');
    setScore({ us: 0, rival: 0 });
    createArena({
      host: viewRef.current, frames, calm, light, rtl: i18n.dir() === 'rtl', signal: abort.signal, sound: music,
      on: {
        progress: setLoaded,
        lost: giveUp,
        over: (winner) => {
          setPhase(winner === 'us' ? 'won' : 'lost');
          setScore(s => ({ ...s, [winner]: s[winner] + 1 }));
        },
        tick: ({ us, rival }) => {
          if (viewRef.current) viewRef.current.dataset.at = [us, rival].map(r => `${r.x.toFixed(1)},${r.z.toFixed(1)}`).join(' ');
        },
      },
    }).then((a) => {
      made = a;
      if (abort.signal.aborted) { a.destroy(); return; }
      arena.current = a;
      a.ready(0, true);
      setPhase('ready');
    }, (error) => {
      if (abort.signal.aborted) return;
      console.warn('The ring could not be lit:', error);
      giveUp();
    });
    const hush = () => music.hush(document.hidden);
    document.addEventListener('visibilitychange', hush);
    return () => {
      abort.abort();
      arena.current = null;
      document.removeEventListener('visibilitychange', hush);
      made?.destroy();
      music.close();
      setSound(false);
    };
  }, [calm, light, frames, i18n]);

  // ---------- the referee ----------
  useEffect(() => {
    if (phase === 'count') {
      if (count === 0) { arena.current?.go(); setPhase('fight'); return undefined; }
      const next = setTimeout(() => setCount(c => c - 1), 900);
      return () => clearTimeout(next);
    }
    if (phase === 'won' || phase === 'lost') {
      // Long enough to watch it fall.
      const next = setTimeout(() => {
        if (Math.max(score.us, score.rival) >= WINS) { arena.current?.rest(); setPhase('done'); }
        else begin(round);
      }, 3600);
      return () => clearTimeout(next);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count]);
  const begin = (n) => {
    arena.current?.ready(n);
    setCount(3);
    setPhase('count');
  };
  const start = () => {
    setScore({ us: 0, rival: 0 });
    begin(0);
    viewRef.current?.closest('.over')?.focus({ preventScroll: true });
  };

  // ---------- driving ----------
  const steer = () => {
    const on = (k) => (held.current.has(k) ? 1 : 0);
    arena.current?.wish(on('up') - on('down'), on('right') - on('left'));
  };
  const onKey = (e) => {
    const way = KEYS[e.code];
    if (!way || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.type === 'keydown') held.current.add(way);
    else held.current.delete(way);
    steer();
    return true;
  };
  useEffect(() => {
    const drop = () => { held.current.clear(); arena.current?.wish(0, 0); };
    window.addEventListener('blur', drop);
    return () => window.removeEventListener('blur', drop);
  }, []);
  // A thumb anywhere on the picture: where it lands is the middle of the stick.
  const thumb = useRef(null);
  const onDown = (e) => {
    if (e.button || thumb.current) return;
    thumb.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    Object.assign(stickRef.current.style, { left: `${e.clientX}px`, top: `${e.clientY}px`, opacity: 1 });
    stickRef.current.firstChild.style.transform = '';
  };
  const onMove = (e) => {
    const at = thumb.current;
    if (!at || at.id !== e.pointerId) return;
    let x = (e.clientX - at.x) / REACH, y = (e.clientY - at.y) / REACH;
    const far = Math.max(1, Math.hypot(x, y));
    x /= far; y /= far;
    stickRef.current.firstChild.style.transform = `translate(${x * REACH}px, ${y * REACH}px)`;
    const soft = (v) => (Math.abs(v) < 0.14 ? 0 : v);
    // Full ahead over a wide arc, so a thumb needn't be exact.
    arena.current?.wish(soft(Math.max(-1, Math.min(1, -y * 1.4))), soft(x));
  };
  const onUp = (e) => {
    if (thumb.current?.id !== e.pointerId) return;
    thumb.current = null;
    stickRef.current.style.opacity = 0;
    arena.current?.wish(0, 0);
  };

  const dots = (n) => Array.from({ length: WINS }, (_, i) => <i key={i} className={i < n ? 'is-won' : ''} />);
  const won = score.us > score.rival;
  const card = failed || ['load', 'ready', 'done'].includes(phase);
  return (
    <Over label={t('drive.title')} className="drive" onClose={onClose} onKey={onKey}>
      <div
        className="drive-view" ref={viewRef} data-phase={phase} aria-hidden="true"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      />
      <div className="drive-stick" ref={stickRef} aria-hidden="true"><i /></div>

      <div className="over-top drive-top">
        <p className="drive-score" role="status" aria-label={t('drive.score', score)}>
          <span><b>{t('drive.you')}</b><span className="drive-dots">{dots(score.us)}</span></span>
          <span><b>{t('drive.rival')}</b><span className="drive-dots">{dots(score.rival)}</span></span>
        </p>
        <button
          type="button" className="over-btn over-btn--round is-text drive-quality" aria-pressed={!light} aria-label={t('film.quality')} title={t('film.quality')}
          disabled={!card} onClick={() => { keepLight(!light); setLight(!light); }}
        >HD</button>
        <button
          type="button" className="over-btn over-btn--round" aria-pressed={sound} aria-label={t('film.sound')} title={t('film.sound')}
          onClick={async () => setSound(await track.current.set(!sound))}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
            {sound ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
          </svg>
        </button>
        <button type="button" className="over-btn over-btn--round" onClick={onClose} aria-label={t('drive.close')}>×</button>
      </div>

      <div className="drive-call" aria-live="assertive">
        {phase === 'count' && <p className="serif" key={count}><small>{t('drive.round', { n: round + 1 })}</small>{count || ''}</p>}
        {phase === 'fight' && <p className="serif drive-go" key="go">{t('drive.go')}</p>}
        {phase === 'won' && <p className="serif">{t('drive.won')}</p>}
        {phase === 'lost' && <p className="serif">{t('drive.lost')}</p>}
      </div>
      {(phase === 'count' || phase === 'fight') && <p className="drive-hint"><span className="for-keys">{t('drive.keys')}</span><span className="for-thumbs">{t('drive.thumb')}</span></p>}

      {card && (
        <section className={`drive-card ${phase === 'done' ? 'drive-card--done' : ''}`}>
          {failed ? (
            <><h2 className="serif">{t('drive.title')}</h2><p>{t('drive.failed')}</p></>
          ) : phase === 'done' ? (
            <>
              <h2 className="serif">{t(won ? 'drive.youWin' : 'drive.rivalWins')}</h2>
              <p className="drive-final serif"><bdi>{score.us} – {score.rival}</bdi></p>
            </>
          ) : (
            <>
              <h2 className="serif">{t('drive.title')}</h2>
              <p>{t('drive.how')}</p>
              <p>{t('drive.edge')}</p>
              <p className="drive-with"><span className="for-keys">{t('drive.keys')}</span><span className="for-thumbs">{t('drive.thumb')}</span></p>
            </>
          )}
          <div className="drive-actions">
            {!failed && phase === 'load' && <span className="drive-load" role="status" aria-label={t('drive.loading')}><i style={{ transform: `scaleX(${Math.max(0.05, loaded)})` }} /></span>}
            {!failed && phase === 'ready' && <button type="button" className="over-btn over-btn--main drive-start" onClick={start}>{t('drive.start')}</button>}
            {!failed && phase === 'done' && <button type="button" className="over-btn over-btn--main drive-start" onClick={start}>{t('drive.again')}</button>}
            {phase !== 'load' && <button type="button" className="over-btn" onClick={() => enterRoom('parts')}>{t('bench.open')}</button>}
          </div>
        </section>
      )}
    </Over>
  );
}
