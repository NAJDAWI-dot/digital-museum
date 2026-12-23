import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { scrollToTarget } from '../lib/scrollTo';
import './Elevator.css';

const FLOORS = [
  { id: 'hero', mark: 'G' },
  { id: 'gallery', mark: 'I' },
  { id: 'toolkit', mark: 'II' },
  { id: 'workshop', mark: '⚙' },
  { id: 'career', mark: 'III' },
  { id: 'volunteering', mark: '♡' },
  { id: 'contact', mark: '✉' },
];

/* The lift down the side of the tower: a brass car that travels with the
   visitor, and a stop for every room. On phones it folds into a dial. */
export default function Elevator({ revealed = true }) {
  const { t } = useTranslation();
  const railRef = useRef(null);
  const [stops, setStops] = useState([]);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);

  useEffect(() => {
    let raf = 0, places = [], known = '';
    // Rooms can be missing (no entries) and the page grows as photos load.
    const survey = () => {
      const found = FLOORS.filter(f => document.getElementById(f.id));
      const key = found.map(f => f.id).join();
      if (key !== known) { known = key; setStops(found); }
      places = found.map(f => document.getElementById(f.id).getBoundingClientRect().top + window.scrollY);
      travel();
    };
    const travel = () => {
      raf = 0;
      if (places.length < 2) return;
      const end = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY >= end - 4 ? Infinity : window.scrollY + window.innerHeight * 0.4;
      let i = places.findLastIndex(p => p <= y);
      if (i < 0) i = 0;
      const next = places[i + 1];
      const part = next === undefined ? 0 : Math.min(1, (y - places[i]) / (next - places[i]));
      railRef.current?.style.setProperty('--car', ((i + part) / (places.length - 1)).toFixed(4));
      setAt(i);
    };
    const onScroll = () => { raf ||= requestAnimationFrame(travel); };
    survey();
    const grown = new ResizeObserver(survey);
    grown.observe(document.querySelector('main'));
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', survey);
    return () => {
      grown.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', survey);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !railRef.current?.contains(e.target)) {
        setOpen(false);
        if (e.type === 'keydown') buttonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', close);
    return () => { window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', close); };
  }, [open]);

  const now = stops[at];
  return (
    <nav ref={railRef} style={{ '--stops': stops.length }} className={`lift ${open ? 'is-open' : ''} ${revealed ? 'is-in' : ''} ${at === 0 && !open ? 'lift--ground' : ''}`} aria-label={t('lift.label')}>
      <button
        ref={buttonRef} type="button" className="lift-dial" aria-expanded={open}
        aria-label={now ? t('lift.dial', { room: t(`lift.${now.id}`) }) : t('lift.label')}
        onClick={() => setOpen(o => !o)}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" /><circle className="lift-dial-ring" cx="24" cy="24" r="22" pathLength="1" /></svg>
        <span aria-hidden="true">{now?.mark}</span>
      </button>
      <div className="lift-shaft">
        <span className="lift-car" aria-hidden="true" />
        <ol>
          {stops.map((f, i) => (
            <li key={f.id}>
              <a
                href={`#${f.id}`} className="lift-stop" aria-current={i === at ? 'location' : undefined}
                onClick={(e) => { e.preventDefault(); setOpen(false); scrollToTarget(`#${f.id}`); }}
              >
                <span className="lift-name mono">{t(`lift.${f.id}`)}</span>
                <span className="lift-mark" aria-hidden="true">{f.mark}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
