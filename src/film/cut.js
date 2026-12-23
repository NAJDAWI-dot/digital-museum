// The cut list of the opening film: what the camera does, and when.
//
// Two clocks are in play. Scroll position (0 to 1) is what the visitor moves.
// Film time (0 to END) is what everything on screen is written against. TEMPO
// ties them together, so a scene can be given more or less running time
// without touching its choreography. Nothing here needs a browser.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ease = (t) => t * t * (3 - 2 * t);
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const smooth = (v, a, b) => ease(clamp((v - a) / (b - a), 0, 1));

export const END = 1.7;

export const SCENES = {
  title: [0, 0.13],
  orbit: [0.13, 0.25],
  wheels: [0.25, 0.32],
  parts: [0.32, 0.51],
  fight: [0.51, 0.7],
  hall: [0.7, 0.85],
  walk: [0.85, 1],
  screens: [1, 1.3],
  archive: [1.3, 1.5],
  finale: [1.5, END],
};

// [film time, seconds into the film when it plays]
const TEMPO = [
  [0, 0],
  [0.85, 50],
  [1, 66],
  [1.3, 89],
  [1.5, 106],
  [END, 126],
];
export const SECONDS = TEMPO.at(-1)[1];

const convert = (v, from, to) => {
  const i = clamp(
    TEMPO.findIndex((k) => v <= k[from]),
    1,
    TEMPO.length - 1,
  );
  const a = TEMPO[i - 1];
  const b = TEMPO[i];
  return lerp(a[to], b[to], (v - a[from]) / (b[from] - a[from]));
};
export const toFilm = (scroll) => convert(clamp(scroll, 0, 1) * SECONDS, 1, 0);
export const toScroll = (film) => convert(clamp(film, 0, END), 0, 1) / SECONDS;

// ---------- where things stand (the sumo ring is at the origin) ----------
export const RING = { r: 6.4, h: 0.4 };
export const VACCINE = { x: 5.2, z: -15 };
// Giant screens, in the order the camera visits them.
export const SCREENS = [
  { x: -11, y: 3.8, z: -64, turn: 0.75 },
  { x: -3.9, y: 5.4, z: -72, turn: 0.14 },
  { x: 3.9, y: 5.4, z: -72, turn: -0.14 },
  { x: 11, y: 3.8, z: -64, turn: -0.75 },
];
export const ARCHIVE = { from: -80, to: -142, half: 4.2 };

// The moment screen i of n is the subject.
export const screenSpan = (i, n) => {
  const [a, b] = SCENES.screens;
  const w = (b - a) / n;
  return [a + w * i, a + w * (i + 1)];
};

// ---------- the match ----------
const LEG = Math.SQRT1_2;
const START = { x: -2.5, z: 2.5 };
export const HEADING = Math.atan2(LEG, -LEG);
const GAP = 2.5;
const along = (d) => ({ x: START.x + LEG * d, z: START.z - LEG * d });

export function robotAt(p) {
  if (p < SCENES.fight[0] || p >= 0.845) return { x: 0, z: 0, turn: Math.max(0, p - 1.5) * 9, roll: 0, spin: 0 };
  if (p < 0.57) {
    const k = ease(smooth(p, 0.515, 0.563));
    return { ...START, turn: HEADING - (1 - k) * 5.2, roll: 0, spin: (1 - k) * 9 };
  }
  const d = p < 0.605 ? clamp((p - 0.582) / 0.023, 0, 1) ** 2 * 1.9 : 1.9 + 4.6 * smooth(p, 0.6, 0.667) ** 0.85;
  const back = p > 0.7 ? ease(smooth(p, 0.7, 0.74)) : 0; // edge recovery: reverse to the centre
  const at = along(d);
  return { x: at.x * (1 - back), z: at.z * (1 - back), turn: HEADING * (1 - back), roll: d * 2.9 - back * 6, spin: 0 };
}

export function rivalAt(p) {
  const r = robotAt(p);
  const at = p < 0.605 ? along(1.9 + GAP) : { x: r.x + LEG * GAP, z: r.z - LEG * GAP };
  const fall = clamp((p - 0.655) / 0.032, 0, 1);
  return {
    x: at.x + LEG * fall * 2.4,
    z: at.z - LEG * fall * 2.4,
    lift: smooth(p, 0.603, 0.63) * 0.3,
    fall,
    wobble: Math.sin(p * 900) * 0.025 * smooth(p, 0.6, 0.61) * (1 - smooth(p, 0.65, 0.66)),
  };
}

// ---------- the camera ----------
// Each shot returns [camera xyz, target xyz, field of view] for its own time t.
// `set` says how many screens hang in the screening room, how big they are and
// whether the picture is taller than it is wide.
const DOOR = [[0, 4.1, -45.5], [0, 4.6, -72], 50];

function inFrontOf(i, set) {
  const s = SCREENS[i];
  const { w, h } = set.sizes[i];
  const d = Math.max(w / 0.62, h / 0.45) * (set.tall ? 1.15 : 1);
  return [[s.x + Math.sin(s.turn) * d, s.y, s.z + Math.cos(s.turn) * d], [s.x, s.y, s.z], 40];
}
const between = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), lerp(a[2], b[2], k)];

const SHOTS = [
  {
    at: SCENES.title,
    cam: (t) => [mix([-3.3, 0.95, 6.2], [-2.5, 0.8, 4.9], ease(t)), mix([0, 1.75, 0], [0.1, 1.35, 0.3], ease(t)), 34],
  },
  {
    at: SCENES.orbit,
    cam: (t) => {
      const a = lerp(-0.47, 2.35, ease(t));
      const r = lerp(5.5, 4.4, Math.sin(t * Math.PI));
      return [
        [Math.sin(a) * r, lerp(0.8, 2.3, ease(t)), Math.cos(a) * r],
        mix([0.1, 1.35, 0.3], [0, 0.95, 0], Math.min(1, t * 3)),
        34,
      ];
    },
  },
  {
    at: SCENES.wheels,
    cam: (t) => [mix([3.3, 0.75, 2.1], [3.0, 0.7, -0.9], t), mix([1.1, 0.72, 0.7], [1.1, 0.72, -0.3], t), 30],
  },
  {
    at: SCENES.parts,
    cam: (t) => {
      const a = lerp(0.95, -0.6, ease(t));
      return [[Math.sin(a) * 10.4, lerp(3.9, 3.3, t), Math.cos(a) * 10.4], [0, 2.4, 0.1], 34];
    },
  },
  { at: [0.51, 0.575], cam: (t) => [mix([-8.6, 5.4, 7.6], [-7.6, 4.2, 7.6], t), [0, 0.4, 0], 38] },
  {
    at: [0.575, 0.632],
    cam: (t) => {
      const r = robotAt(lerp(0.575, 0.632, t));
      return [[r.x + 4.9 - t * 0.5, 1.5, r.z + 4.4 - t * 0.6], [r.x + 1.25, 1, r.z - 1.25], 38];
    },
  },
  {
    at: [0.632, 0.7],
    cam: (t, set) => {
      const look = mix([3.4, 0.9, -3.4], [5.2, 0.55, -5], ease(t));
      if (set.tall) {
        look[0] -= 0.9;
        look[2] += 0.9;
      }
      return [mix([10.6, 1.5, 1.4], [11.2, 1.7, -0.4], ease(t)), look, 38];
    },
  },
  { at: SCENES.hall, cam: (t) => between([[1.6, 1.3, 6.4], [0.6, 0.8, -2], 36], [[0, 7.4, 31], [0, 5.2, -20], 50], inOut(t)) },
  {
    at: SCENES.walk,
    cam: (t) => {
      const box = [VACCINE.x - 0.9, 2.5, VACCINE.z];
      if (t < 0.4) {
        const k = ease(t / 0.4);
        return [
          mix([0, 7.4, 31], [0.2, 3.3, -8.6], k),
          mix([0, 5.2, -20], box, ease(clamp((t / 0.4) * 1.15 - 0.15, 0, 1))),
          lerp(50, 40, k),
        ];
      }
      if (t < 0.62) return [mix([0.2, 3.3, -8.6], [-0.3, 3.1, -11.6], ease((t - 0.4) / 0.22)), box, 40];
      const k = ease(clamp((t - 0.62) / 0.38, 0, 1));
      return [mix([-0.3, 3.1, -11.6], DOOR[0], k), mix(box, DOOR[1], ease(clamp(k * 1.7, 0, 1))), lerp(40, DOOR[2], k)];
    },
  },
  {
    // From screen to screen: arrive, then drift closer.
    at: SCENES.screens,
    cam: (t, set) => {
      const n = set.sizes.length;
      if (!n) return DOOR;
      const i = Math.min(n - 1, Math.floor(t * n));
      const f = clamp(t * n - i, 0, 1);
      const from = i ? closer(inFrontOf(i - 1, set), 1) : DOOR;
      return between(from, closer(inFrontOf(i, set), f), ease(clamp(f / 0.42, 0, 1)));
    },
  },
  {
    // Under the screens and into the archive, turning towards the pictures.
    at: SCENES.archive,
    cam: (t, set) => {
      const n = set.sizes.length;
      const from = n ? closer(inFrontOf(n - 1, set), 1) : DOOR;
      const inside = [[0, 2.35, -71], [0, 2.5, -96], 50];
      if (t < 0.2) return between(from, inside, ease(t / 0.2));
      const k = (t - 0.2) / 0.8;
      const z = lerp(-71, ARCHIVE.to + 5, lerp(ease(k), k, 0.6));
      const sway = Math.sin(k * Math.PI * 5) * Math.sin(k * Math.PI);
      return [[sway * 0.5, 2.35, z], [sway * 5, 2.5, z - 25], 50];
    },
  },
  {
    at: SCENES.finale,
    cam: (t) => {
      const a = lerp(0.5, -0.35, ease(t));
      const r = lerp(12.5, 17, ease(t));
      return [[Math.sin(a) * r, lerp(2.6, 5.2, ease(t)), Math.cos(a) * r], [0, lerp(1.4, 2.6, t), 0], 42];
    },
  },
];

const closer = ([pos, look, fov], f) => [mix(pos, look, 0.07 * f), look, fov];

export function cameraAt(p, set) {
  const shot = SHOTS.find((s) => p < s.at[1]) || SHOTS.at(-1);
  const t = clamp((p - shot.at[0]) / (shot.at[1] - shot.at[0]), 0, 1);
  return { shot: shot.at, view: shot.cam(t, set).map((v) => (Array.isArray(v) ? [...v] : v)) };
}

// Held frames for visitors who prefer reduced motion: one per idea, no moves.
export const stillsFor = (screens, years) => [
  0.06,
  0.17,
  0.22,
  0.29,
  0.43,
  0.55,
  0.6,
  0.68,
  0.82,
  0.93,
  ...Array.from({ length: screens }, (_, i) => screenSpan(i, screens)[0] + 0.7 * (0.3 / screens)),
  ...Array.from({ length: years }, (_, i) => (yearSpan(i, years)[0] + yearSpan(i, years)[1]) / 2),
  1.6,
];

// When year i of n from the timeline is on screen, once inside the archive.
export function yearSpan(i, n) {
  const from = SCENES.archive[0] + 0.045;
  const w = (SCENES.archive[1] - 0.032 - from) / n;
  return [from + w * i, from + w * (i + 1)];
}
