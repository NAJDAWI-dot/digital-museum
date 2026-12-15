// "Lights up": how things arrive in the night gallery. Instead of rising
// into place they brighten from dim to lit, with only a hair of travel.
// Spread the result on a motion.* element: <motion.div {...lightsUp(inView)}>
const EASE = [0.16, 1, 0.3, 1];

const prefersReduced = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The filter is dropped once lit: a lingering `filter` would make the element
// the containing block for any position:fixed overlay rendered inside it.
const LIT = { opacity: 1, y: 0, filter: 'brightness(1)', transitionEnd: { filter: 'none' } };

export function lightsUp(active, delay = 0) {
  // Reduced motion: already lit on first paint, nothing animates.
  if (prefersReduced()) return { 'data-lights-up': '', initial: false, animate: { opacity: 1, y: 0 } };
  return {
    'data-lights-up': '',
    initial: { opacity: 0, y: 8, filter: 'brightness(0.5)' },
    animate: active ? LIT : undefined,
    transition: { duration: 0.9, delay, ease: EASE },
  };
}
