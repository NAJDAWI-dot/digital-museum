// The match as rigid bodies, not as a drawing of one. Everything happens in the
// vertical plane the two robots push along: `d` is the distance along the push
// from where robot 311 starts, `y` is height. Robot 311 stays level on its
// wheels and is moved by the grip of its tyres; the rival is a free body that
// can be lifted, tipped over the edge and dropped on the floor.
//
// It is worked out once, when the film loads, and read back by time, so the
// film can be scrubbed both ways. The film shows it slowed down: at this scale
// real gravity would be about 118 units/s² and the fall over in a blink.
const G = 9,
  POWER = 7.4; // what six motors can pull with, before the tyres slip
export const TYRE = 0.31; // radius of robot 311's wheels
export const TRACK = 1.007; // from its middle to the middle of a tyre
const GRIP = 0.42; // the rival's locked tyres, sliding on the ring
const RIVAL = {
  a: -0.05, // centre of mass: along the body (towards its nose), and up
  b: 0.42,
  m: 0.95,
  i: 0.4, // moment of inertia about it
  wheels: [
    [-0.6, 0.33],
    [0.45, 0.33],
  ],
  r: 0.33,
  hull: [
    [0.75, 0.25],
    [0.75, 0.87],
    [-0.95, 0.25],
    [-0.95, 0.87],
    [0.45, 1.02],
    [-0.75, 1.02],
    [1.285, 0.037],
    [0.715, 0.443],
  ],
  solids: [
    [
      [-0.95, 0.25],
      [-0.95, 0.94],
      [0.75, 0.87],
      [0.75, 0.25],
    ],
    [
      [0.75, 0.25],
      [0.715, 0.443],
      [1.285, 0.037],
    ],
  ],
};
// Robot 311's side view: the lip of its blade, its front plate, its sensors.
// It reaches below the ring's surface so that nothing is ever pushed down
// through it.
const FRONT = [
  [
    [0.2, -1],
    [0.2, 1.12],
    [0.95, 1.12],
    [0.98, -1],
  ],
  [
    [0.2, -1],
    [0.2, 0.2],
    [0.98, 0.2],
    [1.28, 0],
    [1.28, -1],
  ],
];

// How deep a point is inside a convex outline, and the way out.
function inside(shape, x, y) {
  let best = null;
  for (let i = 0; i < shape.length; i++) {
    const [ax, ay] = shape[i],
      [bx, by] = shape[(i + 1) % shape.length],
      l = Math.hypot(bx - ax, by - ay),
      nx = -(by - ay) / l,
      ny = (bx - ax) / l, // outlines run clockwise, so this points out
      deep = -((x - ax) * nx + (y - ay) * ny);
    if (deep <= 0) return null;
    if (!best || deep < best.deep) best = { deep, nx, ny };
  }
  return best;
}

/**
 * @param edge   distance from the start to the edge of the ring
 * @param line   how wide the white line at the edge is
 * @param high   height of the ring
 * @param gap    where the rival stands
 * @param length seconds to work out
 */
export function playMatch({ edge, line, high, gap, length }) {
  const DT = 1 / 1200,
    EVERY = 10, // kept 120 times a second
    HARD = 9000,
    DAMP = 90;
  const us = { d: 0, v: 0, roll: 0, tip: 0, tipV: 0 },
    it = { d: gap, y: high + RIVAL.b, t: 0, vd: 0, vy: 0, w: 0, yaw: 0 };
  // The rival looks back at us, so its nose points down the axis.
  it.d -= RIVAL.a;
  const kept = [],
    events = { hit: 0, line: 0, over: 0, land: 0, rest: 0 };
  let stopping = false,
    back = false;

  for (let n = 0, t = 0; t <= length; n++, t += DT) {
    const c = Math.cos(it.t),
      s = Math.sin(it.t);
    let fd = 0,
      fy = -RIVAL.m * G,
      torque = 0,
      push = 0,
      floor = 0;
    // A push at world offset (x, y) from the rival's centre of mass, out along
    // (nx, ny), with grip against whatever it slides on.
    const press = (x, y, nx, ny, deep, grip, other = 0) => {
      const vd = it.vd + it.w * y - other,
        vy = it.vy - it.w * x,
        out = vd * nx + vy * ny,
        f = Math.max(0, HARD * deep - DAMP * out),
        slide = vd * -ny + vy * nx,
        hold = -grip * f * Math.max(-1, Math.min(1, slide / 0.04)),
        px = f * nx - hold * ny,
        py = f * ny + hold * nx;
      fd += px;
      fy += py;
      torque += px * y - py * x;
      return [f, px];
    };
    const at = ([a, b]) => {
      const x = -(a - RIVAL.a),
        y = b - RIVAL.b;
      return [x * c + y * s, -x * s + y * c];
    };
    const ground = (x, y, r, grip) => {
      const d = it.d + x,
        h = it.y + y;
      if (d < edge) {
        const up = high + r - h,
          side = d - (edge - r);
        if (up > 0) {
          // Struck from the side rather than from above.
          if (r === 0 && up > 0.06 && edge - d < up) press(x, y, 1, 0, edge - d, grip);
          else if (r === 0 || side <= 0 || h > high) press(x, y - r, 0, 1, Math.min(up, 0.2), grip);
        }
      } else {
        if (h - r < 0) floor += press(x, y - r, 0, 1, r - h, grip)[0];
        if (r && h > high) {
          const e = Math.hypot(d - edge, h - high);
          if (e < r) press(edge - it.d, high - it.y, (d - edge) / e, (h - high) / e, r - e, grip);
        } else if (r && d - r < edge) press(x - r, y, 1, 0, edge + r - d, grip);
      }
    };
    for (const w of RIVAL.wheels) {
      const [x, y] = at(w);
      ground(x, y, RIVAL.r, it.y > high ? GRIP : 0.55);
      // Robot 311's front against the tyre.
      const px = Math.max(-1, Math.min(1.26, it.d + x - us.d)),
        gapX = it.d + x - us.d - px;
      if (gapX < RIVAL.r && it.y + y - high < 1.1) push += press(x - gapX, y, 1, 0, RIVAL.r - gapX, 0.2, us.v)[1];
    }
    for (const p of RIVAL.hull) {
      const [x, y] = at(p);
      ground(x, y, 0, 0.4);
      for (const shape of FRONT) {
        const into = inside(shape, it.d + x - us.d, it.y + y - high);
        if (into) push += press(x, y, into.nx, into.ny, into.deep, 0.12, us.v)[1];
      }
    }
    // Corners that can poke into the rival: the edge of the ring, and our own.
    const poke = (d, h, v, grip) => {
      const x = d - it.d,
        y = h - it.y,
        a = -(x * c - y * s) + RIVAL.a,
        b = x * s + y * c + RIVAL.b;
      for (const solid of RIVAL.solids) {
        const into = inside(solid, a, b);
        if (!into) continue;
        // Out of the rival for the corner means the other way for the rival.
        const lx = into.nx,
          ly = -into.ny,
          f = press(x, y, lx * c + ly * s, -lx * s + ly * c, into.deep, grip, v);
        return f[1];
      }
      return 0;
    };
    poke(edge, high, 0, 0.35);
    push += poke(us.d + 0.95, high + 1.12, us.v, 0.2) + poke(us.d + 0.98, high + 0.22, us.v, 0.2);

    if (push && !events.hit) events.hit = t;
    if (!events.line && us.d + 1.14 > edge - line) events.line = t;
    if (!events.over && it.d + 0.6 > edge) events.over = t;
    if (floor > 1) events.land ||= t;
    // It rears up, comes down again, and that is the last knock.
    if (events.land && it.w < -1) back = true;
    if (back && it.w > -0.3) events.rest ||= t;

    // Robot 311: throttle, then the line sensor stops it. Tyres can't pull
    // harder than they grip.
    const throttle = events.hit ? 1 : Math.min(1, t / 0.25) * 0.45;
    let pull = Math.max(-0.95 * G, Math.min(0.95 * G, POWER * throttle * (1 - us.v / 4.2)));
    if (events.line) {
      stopping = true;
      pull = us.v > 0.01 ? -0.95 * G : 0;
    }
    const was = us.v;
    us.v += (pull - push) * DT;
    if (stopping && us.v < 0) us.v = 0;
    us.d += us.v * DT;
    // Pushing hard, the tyres turn a little faster than the robot moves.
    us.roll += (us.v * (events.hit && !stopping ? 1.12 : stopping ? 0.35 : 1.02) * DT) / TYRE;
    // The body rocks on its soft tyres.
    const jerk = Math.max(-14, Math.min(14, (us.v - was) / DT));
    us.tipV += (-900 * us.tip - 22 * us.tipV - 1.5 * jerk) * DT;
    us.tip += us.tipV * DT;

    it.vd += (fd / RIVAL.m) * DT;
    it.vy += (fy / RIVAL.m) * DT;
    it.w += (torque / RIVAL.i) * DT;
    it.d += it.vd * DT;
    it.y += it.vy * DT;
    it.t += it.w * DT;
    // Off the edge nothing keeps it square to the push any more.
    if (events.over && !events.land) it.yaw += 0.28 * DT;

    if (n % EVERY === 0) {
      const [x, y] = at([0, 0]);
      kept.push([us.d, us.roll, us.v, us.tip, it.d + x, it.y + y, it.t, it.yaw, push]);
    }
  }
  const at = (t) => {
    const f = Math.max(0, Math.min(kept.length - 1.001, t * 120)),
      i = Math.floor(f),
      a = kept[i],
      b = kept[i + 1];
    const [d, roll, v, tip, rd, ry, rt, yaw, push] = a.map((k, j) => k + (b[j] - k) * (f - i));
    return { us: { d, roll, v, tip }, rival: { d: rd, y: ry, tip: rt, yaw }, push };
  };
  return { at, events, length };
}
