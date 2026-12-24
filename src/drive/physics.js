// The sumo match a visitor drives, as rigid bodies. On the ring each robot is a
// body seen from above, moved only by what its tyres can grip; once its middle
// is past the edge it becomes a body seen from the side, which tips over the
// edge, falls and lands. Units and sizes are the film's (src/film/match.js).
//
// Nothing here draws or reads a clock: step(dt) does it all, so a match can be
// played out in a test.
import { RING } from '../film/cut.js';

const G = 9;
export const LINE = 0.42; // the white border, which the line sensors look for
const ROBOTS = {
  us: { m: 1, front: 1.24, back: 0.92, side: 1.13, track: 1.007, axles: [0.66, 0, -0.65], tyre: 0.31, high: 1.05 },
  rival: { m: 0.95, front: 1.24, back: 0.95, side: 1.1, track: 0.97, axles: [0.45, -0.6], tyre: 0.33, high: 1.02 },
};
const POWER = 8.6, // all motors together, standing still
  TOP = 4.4, // speed with nothing to push
  GRIP = 0.98, // along a tyre
  SIDE = 0.8, // across it, being shoved sideways
  SCRUB = 0.4, // across it, turning on the spot as skid steering does
  BRAKE = 0.5, // what stopped motors hold against, of their full power
  BLADE = 0.4, // how much of its weight a robot loses to a blade under it
  STEP = 1 / 240;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function make(kind, x, z, turn) {
  return {
    ...ROBOTS[kind], kind, x, z, turn,
    vx: 0, vz: 0, w: 0, // speed and spin
    left: 0, right: 0, // how far each side's wheels have rolled
    go: 0, steer: 0, power: 1, // the driver's wishes, -1..1; steering to the right is positive
    lifted: 0, // 0..1, a blade is under it
    lean: 0, leanTo: [0, 1], // the tilt that gives it, and which way
    touch: false, slip: 0, fall: null,
  }; // prettier-ignore
}
const facing = (r) => [Math.sin(r.turn), Math.cos(r.turn)];

function corners(r) {
  const [s, c] = facing(r);
  // Clockwise or not doesn't matter: only used against axes and for depth.
  return [[r.side, r.front], [-r.side, r.front], [-r.side, -r.back], [r.side, -r.back]].map(([a, b]) => [
    r.x + a * c + b * s,
    r.z - a * s + b * c,
  ]);
}
const local = (r, x, z) => {
  const [s, c] = facing(r),
    dx = x - r.x,
    dz = z - r.z;
  return [dx * c - dz * s, dx * s + dz * c]; // across, along
};

// Where two robots overlap: the way out of a (towards b), how deep, and where.
function meet(a, b) {
  const pa = corners(a),
    pb = corners(b);
  let best = null;
  for (const r of [a, b]) {
    const [s, c] = facing(r);
    for (const [nx, nz] of [[s, c], [c, -s]]) {
      const on = (list) => list.map(([x, z]) => x * nx + z * nz),
        A = on(pa),
        B = on(pb),
        ab = Math.max(...A) - Math.min(...B),
        ba = Math.max(...B) - Math.min(...A);
      if (ab <= 0 || ba <= 0) return null;
      const deep = Math.min(ab, ba);
      if (!best || deep < best.deep) best = ab < ba ? { deep, nx, nz } : { deep, nx: -nx, nz: -nz };
    }
  }
  const within = (r, list) => list.filter(([x, z]) => {
    const [p, q] = local(r, x, z);
    return Math.abs(p) <= r.side + 0.02 && q <= r.front + 0.02 && q >= -r.back - 0.02;
  });
  const at = [...within(a, pb), ...within(b, pa)];
  if (!at.length) at.push([(a.x + b.x) / 2, (a.z + b.z) / 2]);
  best.x = at.reduce((t, p) => t + p[0], 0) / at.length;
  best.z = at.reduce((t, p) => t + p[1], 0) / at.length;
  return best;
}

function drive(r, dt) {
  const [s, c] = facing(r),
    inertia = (r.m * ((r.side * 2) ** 2 + (r.front + r.back) ** 2)) / 12;
  const wheels = r.axles.flatMap((b) => [r.track, -r.track].map((a) => ({ a, x: a * c + b * s, z: -a * s + b * c })));
  const held = wheels.filter((o) => Math.hypot(r.x + o.x, r.z + o.z) < RING.r);
  if (held.length) {
    const load = (r.m * G * (1 - r.lifted * BLADE)) / held.length;
    r.slip = 0;
    for (const o of held) {
      // Its left wheels are on +x when it faces +z.
      const want = clamp(r.go + (o.a > 0 ? -1 : 1) * r.steer * -0.8, -1, 1);
      const vx = r.vx + r.w * o.z,
        vz = r.vz - r.w * o.x,
        along = vx * s + vz * c,
        across = vx * c - vz * s,
        drift = r.vx * c - r.vz * s; // of the whole robot; the rest is its turning
      let pull = ((r.m * POWER * r.power) / wheels.length) * (want ? clamp((want - along / TOP) * 2.6, -1, 1) : clamp(-along * 4, -BRAKE, BRAKE));
      pull = clamp(pull, -GRIP * load, GRIP * load);
      const hold =
        clamp(-drift * r.m * 11, -SIDE * load, SIDE * load) + clamp((drift - across) * r.m * 11, -SCRUB * load, SCRUB * load);
      r.slip = Math.max(r.slip, Math.abs(across));
      const fx = pull * s + hold * c,
        fz = pull * c - hold * s;
      r.vx += (fx / r.m) * dt;
      r.vz += (fz / r.m) * dt;
      r.w += ((o.z * fx - o.x * fz) / inertia) * dt;
    }
  }
  r.x += r.vx * dt;
  r.z += r.vz * dt;
  r.turn += r.w * dt;
  const ahead = r.vx * s + r.vz * c,
    push = r.touch ? r.go * 0.6 : 0; // pushing hard, tyres turn faster than it moves
  r.left += ((ahead - r.w * r.track + push) / r.tyre) * dt;
  r.right += ((ahead + r.w * r.track + push) / r.tyre) * dt;
  r.lean += (r.lifted * 0.13 - r.lean) * (1 - Math.exp(-dt * 14));
}

function collide(a, b, dt) {
  const hit = meet(a, b);
  a.touch = b.touch = Boolean(hit);
  let bump = 0;
  const under = { us: 0, rival: 0 };
  if (hit) {
    const { nx, nz, deep } = hit,
      ra = [hit.x - a.x, hit.z - a.z],
      rb = [hit.x - b.x, hit.z - b.z],
      I = (r) => (r.m * ((r.side * 2) ** 2 + (r.front + r.back) ** 2)) / 12;
    const kick = (ux, uz, j) => {
      for (const [r, o, k] of [[a, ra, -j], [b, rb, j]]) {
        r.vx += (ux * k) / r.m;
        r.vz += (uz * k) / r.m;
        r.w += ((o[1] * ux - o[0] * uz) * k) / I(r);
      }
    };
    const speed = (ux, uz) =>
        (b.vx + b.w * rb[1] - a.vx - a.w * ra[1]) * ux + (b.vz - b.w * rb[0] - a.vz + a.w * ra[0]) * uz,
      stiff = (ux, uz) =>
        1 / a.m + 1 / b.m + (ra[1] * ux - ra[0] * uz) ** 2 / I(a) + (rb[1] * ux - rb[0] * uz) ** 2 / I(b);
    const closing = -speed(nx, nz);
    if (closing > 0) {
      bump = closing;
      const j = (closing * (closing > 0.8 ? 1.18 : 1)) / stiff(nx, nz);
      kick(nx, nz, j);
      const slide = speed(-nz, nx);
      kick(-nz, nx, clamp(-slide / stiff(-nz, nx), -0.25 * j, 0.25 * j));
    }
    const out = Math.max(0, deep - 0.005) * Math.min(1, dt * 40);
    a.x -= (nx * out * b.m) / (a.m + b.m);
    a.z -= (nz * out * b.m) / (a.m + b.m);
    b.x += (nx * out * a.m) / (a.m + b.m);
    b.z += (nz * out * a.m) / (a.m + b.m);
    // A blade gets under whatever isn't a blade itself.
    const blade = (r) => local(r, hit.x, hit.z)[1] > r.front - 0.35,
      A = blade(a),
      B = blade(b);
    if (A && !B) {
      under[b.kind] = 1;
      b.leanTo = [nx, nz];
    }
    if (B && !A) {
      under[a.kind] = 1;
      a.leanTo = [-nx, -nz];
    }
  }
  for (const r of [a, b]) r.lifted += (under[r.kind] - r.lifted) * (1 - Math.exp(-dt * (under[r.kind] ? 9 : 6)));
  return { bump, at: hit };
}

// Over the edge: from here it is a body in the upright plane through the ring's
// middle. d is how far out it is, y how high its centre, t how far tipped.
function letGo(r) {
  const d = Math.hypot(r.x, r.z) || 1,
    out = [r.x / d, r.z / d],
    [s, c] = facing(r),
    along = Math.abs(out[0] * s + out[1] * c),
    across = Math.abs(out[0] * c - out[1] * s),
    ends = (r.front - 0.15) * along + r.side * across,
    wide = 0.62 * along + r.track * across,
    mid = 0.45; // its centre of mass, above its wheels' feet
  r.fall = {
    out, d, mid,
    y: RING.h + mid, t: r.lean, vd: Math.max(0.9, r.vx * out[0] + r.vz * out[1]), vy: 0, w: 0.25, still: 0, landed: false,
    points: [[-ends, 0.24], [ends, 0.24], [-ends, 0.8], [ends, 0.8], [-ends * 0.7, r.high], [ends * 0.7, r.high]],
    wheels: [-wide, wide],
  }; // prettier-ignore
}
function fall(r, dt) {
  const f = r.fall;
  let knock = 0;
  if (f.still > 0.6) return 0;
  const N = 6,
    h = dt / N;
  for (let n = 0; n < N; n++) {
    const s = Math.sin(f.t),
      c = Math.cos(f.t);
    let fd = 0,
      fy = -r.m * G,
      torque = 0;
    const press = (x, y, nx, ny, deep, grip) => {
      const vd = f.vd + f.w * y,
        vy = f.vy - f.w * x,
        push = Math.max(0, 5200 * deep - 70 * (vd * nx + vy * ny)),
        slide = vd * ny - vy * nx,
        hold = -grip * push * clamp(slide / 0.05, -1, 1),
        px = push * nx + hold * ny,
        py = push * ny - hold * nx;
      fd += px;
      fy += py;
      torque += px * y - py * x;
      if (f.d + x > RING.r && deep > 0.004) knock = Math.max(knock, -f.vy);
    };
    // Tipping by t carries what was up towards out.
    const at = (a, b) => [a * c + (b - f.mid) * s, -a * s + (b - f.mid) * c];
    const rest = (x, y, radius) => {
      const d = f.d + x,
        up = f.y + y;
      if (d < RING.r) {
        const deep = RING.h + radius - up;
        if (deep > 0) press(x, y - radius, 0, 1, Math.min(deep, 0.12), 0.35);
      } else {
        if (up - radius < 0) press(x, y - radius, 0, 1, Math.min(radius - up, 0.15), 0.6);
        if (up - radius < RING.h && d - radius < RING.r && f.landed) press(x - radius, y, 1, 0, Math.min(RING.r - d + radius, 0.05), 0.2);
      }
    };
    for (const [a, b] of f.points) rest(...at(a, b), 0);
    for (const a of f.wheels) rest(...at(a, r.tyre), r.tyre);
    // The edge of the ring against its underside.
    const x = RING.r - f.d,
      y = RING.h - f.y,
      a = x * c - y * s,
      b = x * s + y * c + f.mid;
    if (b > 0.24 && b < 0.7 && Math.abs(a) < -f.points[0][0]) press(x, y, s, c, Math.min(b - 0.24, 0.12), 0.3);
    f.vd += (fd / r.m) * h;
    f.vy += (fy / r.m) * h;
    f.w += (torque / (r.m * 0.5)) * h;
    f.w *= 1 - 0.4 * h;
    f.d += f.vd * h;
    f.y += f.vy * h;
    f.t += f.w * h;
  }
  if (knock > 0.5) f.landed = true;
  f.still = f.landed && Math.hypot(f.vd, f.vy, f.w) < 0.12 ? f.still + dt : 0;
  r.x = f.out[0] * f.d;
  r.z = f.out[1] * f.d;
  return knock;
}

// The rival's program. Search, turn to what its sensors see, charge; and if a
// shoving match goes nowhere, let go and come round the side.
function think(r, it, mind, dt) {
  const level = [0.7, 0.88, 1][Math.min(2, mind.round)];
  r.power = [0.78, 1, 1.15][Math.min(2, mind.round)];
  let dx = it.x - r.x,
    dz = it.z - r.z;
  const far = Math.hypot(dx, dz) || 1,
    [is, ic] = facing(it),
    seen = (-dx * is - dz * ic) / far; // 1: straight ahead of the other's blade
  // After the first round it stops coming straight on: it runs wide past the
  // blade first, and turns in on a side.
  if (mind.round && seen > 0.55 && !r.touch && Math.hypot(it.x, it.z) < 4.5) {
    mind.side ||= (r.x - it.x) * ic - (r.z - it.z) * is < 0 ? -1 : 1;
    const wide = mind.wide * mind.side;
    [dx, dz] = [dx + ic * wide + is * 0.5, dz - is * wide + ic * 0.5];
  } else if (!r.touch && !mind.back) mind.side = 0;
  const aim = wrap(r.turn - Math.atan2(dx, dz)); // to its right is positive, as steering is
  mind.stuck = r.touch && Math.hypot(r.vx, r.vz) < 0.35 ? mind.stuck + dt : Math.max(0, mind.stuck - dt * 2);
  if (mind.stuck > 1.6) Object.assign(mind, { stuck: 0, back: 0.75, side: Math.random() < 0.5 ? -1 : 1 });
  if (mind.back > 0) {
    mind.back = Math.max(0, mind.back - dt);
    r.go = -0.7;
    r.steer = 0.55 * mind.side;
    return;
  }
  const out = Math.hypot(r.x, r.z),
    [s, c] = facing(r),
    leaving = (r.x * s + r.z * c) / (out || 1);
  if (mind.round && r.touch && Math.abs(aim) > 0.9) {
    // Shoved from the side: slip off along the other's blade, towards the middle.
    r.go = (leaving > 0 ? -1 : 1) * level;
    r.steer = 0;
    return;
  }
  if (out > RING.r - 1.7 && leaving > 0.35 && !r.touch) {
    // Its own line sensors: stop, and turn for the middle.
    r.go = -0.25;
    r.steer = clamp(wrap(r.turn - Math.atan2(-r.x, -r.z)) * 1.6, -1, 1) * 0.9;
    return;
  }
  const turn = clamp(aim * 2.2, -1, 1) * (0.55 + 0.4 * level);
  r.steer = turn;
  r.go = Math.abs(aim) > 1.1 ? (r.touch ? level * 0.5 : 0) : level * Math.cos(clamp(aim, -1.2, 1.2));
}

/**
 * One round. `round` 0, 1, 2: the rival gets stronger.
 * @returns { us, rival, over, winner, step(dt), wish(go, steer) }; step returns
 *          what could be heard: { bump, at, land }
 */
export function newRound(round = 0) {
  const us = make('us', 0, 3.1, Math.PI), // facing down the hall
    side = Math.random() < 0.5 ? -1 : 1,
    // From the second round on it lines up at an angle, ready to run wide.
    rival = make('rival', 0, -3.1, -(round ? side * (0.7 + Math.random() * 0.7) : 0)),
    mind = { round, stuck: 0, back: 0, wide: 3 + Math.random() * 1.6, side: round ? side : 0 },
    match = { us, rival, winner: null, over: 0 };
  let go = 0,
    steer = 0,
    left = 0;
  const tick = () => {
    const heard = { bump: 0, at: null, land: 0 };
    if (!match.winner) {
      us.go = go;
      us.steer = steer;
      // The line sensors stop robot 311 at the edge by themselves. Only the
      // rival can put it out.
      const [s, c] = facing(us),
        along = us.vx * s + us.vz * c,
        way = Math.sign(Math.abs(along) > 0.3 ? along : go),
        reach = way * ((way > 0 ? us.front : us.back) + (along * along) / 14); // where it can stop
      us.held = !us.touch && way * (us.x * s + us.z * c) > 0 && Math.hypot(us.x + s * reach, us.z + c * reach) > RING.r - LINE / 2;
      if (us.held && way * go >= 0) us.go = way * along > 0.25 ? -way : 0;
      think(rival, us, mind, STEP);
    } else {
      match.over += STEP;
      us.go = us.steer = rival.go = rival.steer = 0;
    }
    for (const r of [us, rival]) {
      if (r.fall) heard.land = Math.max(heard.land, fall(r, STEP));
      else drive(r, STEP);
    }
    if (!us.fall && !rival.fall) {
      const { bump, at } = collide(us, rival, STEP);
      heard.bump = bump;
      heard.at = at;
    } else us.touch = rival.touch = false;
    for (const r of [us, rival])
      if (!r.fall && Math.hypot(r.x, r.z) > RING.r) {
        letGo(r);
        match.winner ??= r === us ? 'rival' : 'us';
      }
    return heard;
  };
  return Object.assign(match, {
    wish(a, b) {
      go = clamp(a, -1, 1);
      steer = clamp(b, -1, 1);
    },
    step(dt) {
      const sum = { bump: 0, at: null, land: 0 };
      for (left += Math.min(dt, 0.1); left >= STEP; left -= STEP) {
        const h = tick();
        if (h.bump > sum.bump) sum.bump = h.bump;
        sum.at = h.at ?? sum.at;
        sum.land = Math.max(sum.land, h.land);
      }
      return sum;
    },
  });
}
