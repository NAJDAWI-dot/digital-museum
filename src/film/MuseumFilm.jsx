import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import { incrementCount } from '../utils/counterApi';
import { SECONDS } from './cut';
import { createFilm } from './film';
import { createSound } from './sound';
import { keepLight, prefersCalm, wantsLight } from './gate';
import { enterRoom } from '../rooms/rooms';
import { writeScript } from './script';
import './MuseumFilm.css';

// Longer than this and the visitor is better off in the museum.
const PATIENCE = 20_000;

/** The opening film, over the whole museum.
 *  curtainUp  the preloader has lifted, so the film may begin
 *  leaving    fading out on the way into the museum
 *  onLeave(project?)  Skip, the end, or a wish to see one exhibit */
export default function MuseumFilm({ curtainUp, leaving, onLeave }) {
  const museum = useMuseum();
  const { t, i18n } = useTranslation();
  const [calm] = useState(prefersCalm);
  // Written once: the film does not change script halfway through.
  const [script] = useState(() => writeScript(museum, t));
  const [film, setFilm] = useState(null);
  const [loaded, setLoaded] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [light, setLight] = useState(wantsLight);
  const rootRef = useRef(null);
  const soundRef = useRef(null);
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;

  useEffect(() => {
    const abort = new AbortController();
    const track = createSound(script.show.screens.length);
    soundRef.current = track;
    const giveUp = () => { if (!abort.signal.aborted) leaveRef.current(); };
    const patience = setTimeout(giveUp, PATIENCE);
    let made;
    createFilm({
      root: rootRef.current,
      show: script.show,
      calm,
      rtl: i18n.dir() === 'rtl',
      light: wantsLight(),
      signal: abort.signal,
      on: { progress: setLoaded, playing: setPlaying, frame: track.frame, lost: giveUp },
    }).then((f) => {
      clearTimeout(patience);
      made = f;
      if (abort.signal.aborted) f.destroy();
      else setFilm(f);
    }, (error) => {
      if (abort.signal.aborted) return;
      console.warn('The film could not open:', error);
      giveUp();
    });
    const hush = () => track.hush(document.hidden);
    document.addEventListener('visibilitychange', hush);
    return () => {
      abort.abort();
      clearTimeout(patience);
      document.removeEventListener('visibilitychange', hush);
      made?.destroy();
      track.close();
    };
  }, [calm, script, i18n]);

  // On from the film into one of the rooms over the museum.
  const enter = (room) => { onLeave(); enterRoom(room); };

  const ready = Boolean(film) && curtainUp;
  useEffect(() => { if (ready) film.start(); }, [ready, film]);

  // The museum behind stands still, and the keyboard belongs to the film.
  useEffect(() => {
    lockScroll();
    rootRef.current.focus({ preventScroll: true });
    return unlockScroll;
  }, []);
  useEffect(() => { if (leaving) { film?.pause(); film?.hold(); soundRef.current.set(false); } }, [leaving, film]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onLeave();
      else if (e.key === ' ' && !e.target.closest?.('button, a, input')) { e.preventDefault(); if (!calm) film?.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [film, calm, onLeave]);

  const open = ({ project, action = 'film.open' }) => (
    <button type="button" className="film-btn film-open" onClick={() => onLeave(project)}>{t(action)}</button>
  );

  return (
    <div
      ref={rootRef}
      className={`film ${ready ? 'film--ready' : ''} ${leaving ? 'film--leaving' : ''}`}
      role="region"
      aria-label={t('film.label')}
      tabIndex={-1}
      data-lenis-prevent
    >
      <div className="film-view" data-film="view">
        <div className="film-stage" data-film="stage" aria-hidden="true" />
        <div className="film-bar film-bar--top" />
        <div className="film-bar film-bar--bottom" />
        <div className="film-flash" data-film="flash" />

        <div className="film-words">
          <div className="film-title" data-film="title">
            <p className="film-name serif">{t('hero.curatorName')}</p>
            <p>{t('film.tagline')}</p>
            <button type="button" className="film-quick" onClick={() => enter('quick')}>{t('quick.title')}</button>
          </div>
          <p className="film-cue" data-film="cue">{t(calm ? 'film.cueCalm' : 'film.cue')}</p>
          {script.says.map((s) => (
            <div key={s.from} className={`film-say ${s.wide ? 'film-say--wide' : ''}`} data-film="say" data-from={s.from} data-to={s.to}>
              {/* "Event - Project" reads as two lines, without the dash. */}
              <h2 className="serif" dir="auto">{s.title.split(' - ').map((part) => <span key={part}>{part} </span>)}</h2>
              {s.text && <p dir="auto">{s.text}</p>}
              {s.project && open(s)}
            </div>
          ))}
          {script.years.map((y) => (
            <div key={y.from} className="film-year" data-film="year" data-from={y.from} data-to={y.to}>
              <p className="serif"><bdi>{y.year}</bdi></p>
              <h2 className="serif" dir="auto">{y.title}</h2>
              <p dir="auto">{y.place}</p>
            </div>
          ))}
          {script.parts.map((p) => (
            <div key={p.key} className="film-tag" data-film="tag" data-part={p.key}>
              <b className="serif">{p.title}</b>
              <span>{p.text}</span>
            </div>
          ))}
          <div className="film-credits" data-film="credits">
            <div data-film="roll">
              <p className="film-credits-by">{t('film.credits.by')}</p>
              <p className="film-credits-name serif">{t('hero.curatorName')}</p>
              {script.credits.map((c) => (
                <section key={c.head}>
                  <h2>{c.head}</h2>
                  <ul>{c.names.map((n) => <li key={n} className="serif"><bdi>{n}</bdi></li>)}</ul>
                </section>
              ))}
            </div>
          </div>
        </div>

        <section className="film-end" data-film="end" inert>
          <h2 className="serif">{t('film.end.title')}</h2>
          <p>{t('film.end.text')}</p>
          <div className="film-end-actions">
            <button type="button" className="film-btn film-enter" onClick={() => onLeave()}>{t('film.end.enter')}</button>
            <button type="button" className="film-btn film-drive" onClick={() => enter('drive')}>{t('drive.open')}</button>
            {!calm && <button type="button" className="film-btn" onClick={() => film?.play()}>{t('film.end.again')}</button>}
          </div>
          <ul className="film-links">
            {script.links.map(({ key, href }) => (
              <li key={key}>
                <a
                  href={href}
                  {...(key === 'email' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                  onClick={key === 'cv' ? () => incrementCount('cv-downloads', 'up') : undefined}
                >
                  {t(`film.links.${key}`)}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <div className="film-load">
          <p className="serif">{t('film.loading')}</p>
          <span className="film-load-line"><i style={{ transform: `scaleX(${Math.max(0.05, loaded)})` }} /></span>
        </div>

        <div className="film-deck">
          {!calm && <button type="button" className="film-btn film-play" disabled={!ready} onClick={() => film?.toggle()}>{t(playing ? 'film.pause' : 'film.play')}</button>}
          <input
            type="range" className="film-seek" data-film="seek" min="0" max="1" step="any" defaultValue="0"
            disabled={!ready} aria-label={t('film.seek')}
            onInput={(e) => { const q = Number(e.target.value); film?.pause(); film?.seek(q); }}
          />
          <button
            type="button" className="film-btn film-hd" aria-pressed={!light} aria-label={t('film.quality')} title={t('film.quality')}
            disabled={!ready} onClick={() => { keepLight(!light); film.light(!light); setLight(!light); }}
          >HD</button>
          {!calm && (
            <button
              type="button" className="film-btn film-sound" aria-pressed={sound} aria-label={t('film.sound')} title={t('film.sound')}
              onClick={async () => setSound(await soundRef.current.set(!sound))}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
                {sound ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
              </svg>
            </button>
          )}
          <button type="button" className="film-btn film-skip" onClick={() => onLeave()}>{t('film.skip')}</button>
        </div>
      </div>
      {/* The length of the film, as something to scroll. */}
      <div className="film-reel" style={{ height: `${SECONDS * 21}vh` }} aria-hidden="true" />
    </div>
  );
}
