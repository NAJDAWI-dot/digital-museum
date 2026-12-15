import React, { useEffect, useRef, useState } from 'react';
import './Cursor.css';

// A torch, not a replacement pointer: the native cursor stays, and a soft
// warm glow follows it so the dark wall brightens a little where you look.
// Over anything carrying data-cursor-label (exhibits, photos) a small pill
// says what a click will do. Mouse and trackpad only; touch gets nothing.
const finePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export default function Cursor() {
  const [enabled] = useState(finePointer);
  const torchRef = useRef(null);
  const labelRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    const torch = torchRef.current;
    const label = labelRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ease = reduced ? 1 : 0.2;
    let tx = 0, ty = 0, x = 0, y = 0;
    let raf = 0;

    // The loop runs only while the glow is catching up, then sleeps.
    const tick = () => {
      x += (tx - x) * ease;
      y += (ty - y) * ease;
      torch.style.translate = `${x}px ${y}px`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(tick) : 0;
    };

    const onMove = (e) => {
      tx = e.clientX; ty = e.clientY;
      if (!torch.classList.contains('on')) { x = tx; y = ty; torch.classList.add('on'); }
      label.style.translate = `${tx}px ${ty}px`;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onOver = (e) => {
      const host = e.target.closest?.('[data-cursor-label]');
      const text = host?.getAttribute('data-cursor-label');
      if (text) { label.textContent = text; label.classList.add('on'); }
      else label.classList.remove('on');
    };
    const onLeave = () => { torch.classList.remove('on'); label.classList.remove('on'); };
    // A click usually opens something on top; don't leave a stale label.
    const onDown = () => label.classList.remove('on');

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <div className="torch" ref={torchRef} aria-hidden="true" />
      <div className="torch-label" ref={labelRef} aria-hidden="true" />
    </>
  );
}
