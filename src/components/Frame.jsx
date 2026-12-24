import React, { useRef, useState } from 'react';
import { photo } from '../lib/assets';
import Stage3D from '../stage/Stage3D';
import './Frame.css';

// A picture hung on the night wall: dark mat, thin gold fillet, a soft wall
// shadow. It "lights" (brightens) on hover and focus. With onOpen the picture
// is a button (opening the gallery wall, an exhibit room…) and carries the
// torch cursor's label. Without a src, `background` fills the window (an
// exhibit with no cover yet). Children sit over the picture (badges).
//
// The picture arrives under gold leaf that turns over into the photo, ripples
// like water under the pointer and billows when the page scrolls fast. All of
// that is drawn over the <img>, which is what remains once things are calm.
// Without 3D the leaf is a drawn shutter; with reduced motion there is none.
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Frame({
  src, alt = '', ratio = '4 / 3', caption, onOpen, label,
  loading = 'lazy', className = '', background, children,
  sizes = '(max-width: 760px) 92vw, 640px', // how wide it hangs, for the lightest copy that will do
}) {
  // Under a mouse, the frame turns towards the pointer like a thing with depth.
  const ref = useRef(null);
  const imgRef = useRef(null);
  const [alive] = useState(() => (calm() ? null : { born: loading === 'eager' ? performance.now() : -Infinity }));
  const lean = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    ref.current.style.setProperty('--lean-x', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    ref.current.style.setProperty('--lean-y', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
    ref.current.classList.add('is-leaning');
  };
  const settle = () => ref.current.classList.remove('is-leaning');

  const picture = (
    <span className="frame-window" style={{ aspectRatio: ratio, background: src ? undefined : background }}>
      {src && <img ref={imgRef} className="frame-img" {...photo(src, loading === 'lazy' ? `auto, ${sizes}` : sizes)} alt={alt} loading={loading} decoding="async" />}
      {src && alive && (
        <Stage3D
          name="picture"
          data={alive}
          live={imgRef}
          surface=".frame"
          now
          className="frame-live"
          fallback={<span className="frame-leaf" aria-hidden="true" />}
        />
      )}
      {children}
    </span>
  );
  return (
    <figure ref={ref} className={`frame ${className}`.trim()} onPointerMove={lean} onPointerLeave={settle}>
      {onOpen ? (
        <button type="button" className="frame-mat frame-open" onClick={onOpen} data-cursor-label={label}>
          {picture}
        </button>
      ) : (
        <span className="frame-mat">{picture}</span>
      )}
      {caption && <figcaption className="frame-caption">{caption}</figcaption>}
    </figure>
  );
}
