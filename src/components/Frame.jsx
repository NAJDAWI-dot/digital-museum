import React, { useRef } from 'react';
import { resolveAsset } from '../lib/assets';
import './Frame.css';

// A picture hung on the night wall: dark mat, thin gold fillet, a soft wall
// shadow. It "lights" (brightens) on hover and focus. With onOpen the picture
// is a button (opening the gallery wall, an exhibit room…) and carries the
// torch cursor's label. Without a src, `background` fills the window (an
// exhibit with no cover yet). Children sit over the picture (badges).
export default function Frame({
  src, alt = '', ratio = '4 / 3', caption, onOpen, label,
  loading = 'lazy', className = '', background, children,
}) {
  // Under a mouse, the frame turns towards the pointer like a thing with depth.
  const ref = useRef(null);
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
      {src && <img className="frame-img" src={resolveAsset(src)} alt={alt} loading={loading} decoding="async" />}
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
