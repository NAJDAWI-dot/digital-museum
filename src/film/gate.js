// Decides whether a visit opens on the film. It is for someone arriving at the
// front door on a machine that can show it; everyone else gets the museum.
const SEEN = 'museum_film_seen';
export const FILM_EVENT = 'museum:play-film';
export const playFilm = () => window.dispatchEvent(new Event(FILM_EVENT));

export const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// smooth: also insist on a real graphics card. Browsers can draw 3D without
// one, at a frame or two a second, and don't always admit it when asked.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
export function hasGraphics(smooth) {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: smooth });
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !(smooth && SOFTWARE.test(card));
  } catch {
    return false;
  }
}

// Once per tab: a reload or a trip back from an exhibit does not replay it.
const seen = () => {
  try {
    return Boolean(sessionStorage.getItem(SEEN));
  } catch {
    return false;
  }
};
export const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN, '1');
  } catch {
    /* private mode */
  }
};

// The visitor's choice of the lighter picture, for the film and the match.
const LIGHT = 'museum_film_light';
export const wantsLight = () => {
  try {
    return localStorage.getItem(LIGHT) === '1';
  } catch {
    return false;
  }
};
export const keepLight = (on) => {
  try {
    localStorage.setItem(LIGHT, on ? '1' : '0');
  } catch {
    /* private mode */
  }
};

export function opensWithFilm() {
  if (window.location.hash || prefersCalm() || seen()) return false;
  const net = navigator.connection;
  if (net?.saveData || /2g/.test(net?.effectiveType || '')) return false;
  return hasGraphics(true);
}
// Asked for by hand, so slow graphics are the visitor's call.
export const canPlayFilm = () => hasGraphics(false);
