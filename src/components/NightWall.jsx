import React, { useEffect, useRef } from 'react';
import './NightWall.css';

// The museum after hours: one dark wall behind the whole page with a single
// pool of light. Each section says how it wants to be lit (data-light); the
// section crossing the middle of the viewport sets the wall's light, and CSS
// eases the pool between settings. No per-frame JS.
export default function NightWall() {
  const wallRef = useRef(null);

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

    return () => { io.disconnect(); mo.disconnect(); };
  }, []);

  return <div className="night-wall" data-light="hero" ref={wallRef} aria-hidden="true" />;
}
