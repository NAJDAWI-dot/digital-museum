// Overlays (exhibit room, gallery wall) can stack, so the page behind is
// locked by count: the last one to close gives scrolling back.
let locks = 0;

export function lockScroll() {
  locks += 1;
  if (locks > 1) return;
  document.body.style.overflow = 'hidden';
  window.__lenis?.stop();
}

export function unlockScroll() {
  locks = Math.max(0, locks - 1);
  if (locks > 0) return;
  document.body.style.overflow = '';
  window.__lenis?.start();
}
