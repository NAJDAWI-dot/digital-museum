// Glide to a section (Lenis when it is running and motion is allowed),
// otherwise jump straight there. Keeps the address in step with the section.
export function scrollToTarget(selector) {
  const el = selector && document.querySelector(selector);
  if (!el) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (window.__lenis && !reduced) window.__lenis.scrollTo(el, { offset: -72, duration: 1.2 });
  else el.scrollIntoView();
  history.replaceState(null, '', selector);
}
