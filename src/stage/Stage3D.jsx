import React, { useEffect, useRef, useState } from 'react';
import { has3D } from './gate';
import './Stage3D.css';

// Nothing is fetched while the preloader or the film is still in front.
async function loadScenes() {
  while (document.querySelector('.preloader, .film, .film-hold, .site-wrapper[inert]')) await new Promise(r => setTimeout(r, 250));
  return Promise.all([import('./engine'), import('./scenes')]);
}

/**
 * A 3D exhibit in the page. Draws scene `name` from ./scenes with `data`.
 * Visitors without a graphics card, or saving data, get `fallback`.
 *
 * `data` is read when the scene is built, so change `key` to rebuild; `live`
 * is a ref whose current value the scene can read every frame.
 */
export default function Stage3D({ name, data, live, label, drag = false, backdrop = false, surface, now = false, onPick, className = '', fallback = null }) {
  const canvasRef = useRef(null);
  const [state, setState] = useState(() => (has3D() ? 'waiting' : 'none'));
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const dataRef = useRef(data);
  const wanted = state !== 'none';

  useEffect(() => {
    if (!wanted) return;
    let view, gone = false;
    loadScenes().then(([{ engine }, scenes]) => {
      if (gone) return;
      view = engine().add(canvasRef.current, (kit) => scenes[name](kit, dataRef.current, live), {
        drag,
        backdrop,
        surface,
        now,
        pick: pickRef.current && ((id) => pickRef.current?.(id)),
        ready: () => setState('ready'),
        fail: () => setState('none'),
      });
    }).catch(() => { if (!gone) setState('none'); });
    return () => { gone = true; view?.remove(); };
  }, [name, drag, backdrop, surface, now, live, wanted]);

  if (!wanted) return fallback;
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`stage3d ${drag ? 'stage3d--drag' : ''} ${drag === 'free' ? 'stage3d--free' : ''} ${state === 'ready' ? 'is-ready' : ''} ${className}`}
    />
  );
}
