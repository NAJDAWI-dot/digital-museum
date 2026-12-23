import React, { useEffect, useMemo, useRef } from 'react';
import { useMuseum } from '../context/MuseumContext';
import Stage3D from '../stage/Stage3D';
import './NightWall.css';

// The museum after hours: one dark wall behind the whole page with a single
// pool of light. Each section says how it wants to be lit (data-light); the
// section crossing the middle of the viewport sets the wall's light, and CSS
// eases the pool between settings.
//
// Behind the light is the building itself: a tall tower the visitor sinks
// through as they scroll (src/stage/tower.js), or, without 3D, a drawing of its
// arches that slides by more slowly than the page.
export default function NightWall() {
  const wallRef = useRef(null);
  const { volunteering } = useMuseum();
  const prints = useMemo(() => volunteering.map(v => v.photos?.[0]).filter(Boolean).slice(0, 8), [volunteering]);

  useEffect(() => {
    const wall = wallRef.current;
    const main = document.querySelector('main');
    if (!wall || !main || !('IntersectionObserver' in window)) return;

    const seen = new WeakSet();
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) wall.dataset.light = e.target.dataset.light;
      }
    }, { rootMargin: '-45% 0px -45% 0px' });

    const watch = () => {
      main.querySelectorAll('[data-light]').forEach(el => {
        if (!seen.has(el)) { seen.add(el); io.observe(el); }
      });
    };
    watch();
    // Lazy sections (the guestbook) arrive later as direct children of <main>.
    const mo = new MutationObserver(watch);
    mo.observe(main, { childList: true });

    // The tower brightens while the visitor travels and dims once they stop.
    let still = 0;
    const onScroll = () => {
      wall.classList.add('is-travelling');
      clearTimeout(still);
      still = setTimeout(() => wall.classList.remove('is-travelling'), 260);
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      io.disconnect(); mo.disconnect();
      window.removeEventListener('scroll', onScroll);
      clearTimeout(still);
    };
  }, []);

  return (
    <div className="night-wall" data-light="hero" ref={wallRef} aria-hidden="true">
      <Stage3D name="tower" data={{ prints }} backdrop className="night-tower" fallback={<Arches />} />
    </div>
  );
}

const ARCHES_TILE = 480; // height of one repeat, matches .night-arches
function Arches() {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const slide = () => {
      raf = 0;
      if (ref.current) ref.current.style.transform = `translate3d(0, ${-((window.scrollY * 0.35) % ARCHES_TILE)}px, 0)`;
    };
    const onScroll = () => { raf ||= requestAnimationFrame(slide); };
    window.addEventListener('scroll', onScroll, { passive: true });
    slide();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);
  return <div className="night-arches" ref={ref} />;
}
