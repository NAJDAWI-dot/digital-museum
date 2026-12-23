// Glide to a section (Lenis when it is running and motion is allowed),
// otherwise jump straight there. Keeps the address in step with the section.
export function scrollToTarget(selector) {
  const el = selector && document.querySelector(selector);
  if (!el) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (window.__lenis && !reduced) {
    // A ride through the tower: longer trips take longer, and every ride sets
    // off and arrives gently.
    const far = Math.abs(el.getBoundingClientRect().top) / window.innerHeight;
    window.__lenis.scrollTo(el, {
      offset: selector === '#hero' ? 0 : -72,
      duration: Math.min(2.6, 1 + far * 0.14),
      easing: x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
    });
  }
  else el.scrollIntoView();
  history.replaceState(null, '', selector);
}
