// The film's soundtrack: real recordings (public/film/sound, credits there)
// placed where things happen in the scene, heard from the camera, inside a hall
// that echoes. What moves is read from the cut list, so sound and picture can't
// drift apart. Nothing is created or downloaded until a visitor turns sound on.
import { RING, SCENES, SCREENS, VACCINE, matchTime, rivalAt, robotAt, screenSpan, smooth } from './cut';
import { resolveAsset } from '../lib/assets';

// Loops are stored as repeats of the same stretch; [seconds in, length].
const LOOPS = { motor: [0.2, 1.45], gear: [0.2, 0.72], drive: [0.2, 2.4] };
const CLIPS = [
  'motor', 'gear', 'drive', 'servo1', 'servo2', 'servo3', 'servo4', 'servo7', 'crash', 'drop', 'thud',
  'metal1', 'metal2', 'metal3', 'ring1', 'ring2', 'step1', 'step2', 'step3', 'breaker', 'latch', 'rush',
]; // prettier-ignore

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const vary = (v, by) => v * (1 + (Math.random() * 2 - 1) * by);

// The moment rib i of the hall lights up: hall.light runs 0 to 9 along an
// S-curve over this stretch, so invert it.
const [LIT_FROM, LIT_TO] = [0.715, 0.81];
const ribLit = (i) => LIT_FROM + (LIT_TO - LIT_FROM) * (0.5 - Math.sin(Math.asin(1 - (2 * (i + 0.5)) / 9) / 3));

const robot = (p) => {
  const r = robotAt(p);
  return [r.x, RING.h + 0.6, r.z];
};
const contact = (p) => {
  const a = robotAt(p),
    b = rivalAt(p);
  return [(a.x + b.x) / 2, 0.8, (a.z + b.z) / 2];
};

const fallen = (event) => {
  const o = rivalAt(matchTime(event));
  return [o.x, 0.2, o.z];
};

// [film time, what is heard]. Each plays when the film passes that moment
// going forwards. `hit(clips, gain, where, rate, delay)`.
const cues = (screens) => [
  // The spotlight strikes: relay, flicker, on.
  [0.0118, (hit) => hit('breaker', 0.8, [1.5, 9, 3], 0.8)],
  [0.0152, (hit) => hit('latch', 0.35, [1.5, 9, 3], 1.1)],
  [0.0168, (hit) => hit('breaker', 0.5, [1.5, 9, 3], 0.95)],
  // The robot comes apart: each group is unlatched, then driven out.
  ...[0.326, 0.333, 0.34, 0.348].map((p, i) => [
    p,
    (hit) => {
      hit(['metal1', 'metal2', 'metal3'], 0.3, robot(p), 1.25 - i * 0.1);
      hit(`servo${i + 1}`, 0.55, robot(p), 0.95 + i * 0.06, 0.05);
    },
  ]),
  [0.366, (hit) => hit('servo7', 0.4, robot(0.366), 0.85)],
  // And back together: driven in, then seated part by part.
  [0.4855, (hit) => hit(['servo2', 'servo3'], 0.6, robot(0.48), 1)],
  ...[0.4965, 0.5, 0.503].map((p) => [p, (hit) => hit(['metal1', 'metal2', 'metal3'], 0.5, robot(p), vary(1, 0.12))]),
  [0.5065, (hit) => (hit('drop', 0.5, robot(0.5), 1.5), hit('ring1', 0.35, robot(0.5), 0.9))],
  // The match: contact, the rival over the edge, its landing and bounces.
  [
    matchTime('hit'),
    (hit) => {
      const at = contact(matchTime('hit'));
      hit('crash', 1.7, at, 0.85);
      hit('ring2', 1.1, at, 0.8);
      hit('metal2', 1.2, at, 0.7, 0.03);
      hit('drop', 1.4, at, 0.8);
    },
  ],
  [matchTime('over'), (hit) => hit('metal3', 0.7, contact(matchTime('over')), 0.65)],
  [
    matchTime('land'),
    (hit) => {
      const at = fallen('land');
      hit('drop', 2, at, 0.7);
      hit('crash', 1.5, at, 0.72);
      hit('metal1', 0.8, at, 0.8, 0.12);
    },
  ],
  [
    matchTime('rest'),
    (hit) => {
      const at = fallen('rest');
      hit('drop', 1.6, at, 0.8);
      hit('metal1', 1, at, 0.8);
      hit('ring1', 0.7, at, 0.75, 0.06);
      hit('metal3', 0.4, at, 0.95, 0.2);
    },
  ],
  // The hall comes on rib by rib, away from the camera.
  ...Array.from({ length: 9 }, (_, i) => [
    ribLit(i),
    (hit) => {
      const at = [i % 2 ? 9 : -9, 8, 22 - i * 9];
      hit('breaker', 0.8, at, vary(0.72, 0.04));
      hit('thud', 0.6, at, 1.1);
    },
  ]),
  [0.863, (hit) => hit('latch', 0.5, [VACCINE.x, 1.5, VACCINE.z], 0.9)],
  // The screens power up together, then each is switched to in turn.
  ...SCREENS.slice(0, screens).map((s, i) => [0.94 + i * 0.006, (hit) => hit('breaker', 2.6, [s.x, s.y, s.z], 0.9)]),
  ...SCREENS.slice(0, screens).map((s, i) => [
    screenSpan(i, screens)[0] + 0.02,
    (hit) => hit('latch', 0.3, [s.x, s.y, s.z], 0.75),
  ]),
  // A rush of air into the white-out at the end of the archive.
  [1.468, (hit) => hit('rush', 0.42, null, 1.15)],
];

// An empty stone hall as an impulse response: a few distinct early reflections,
// then a tail that loses its top end first, as air and stone take it.
function room(ctx, seconds, size, damp) {
  const n = Math.floor(ctx.sampleRate * seconds),
    ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      low += (Math.random() * 2 - 1 - low) * Math.max(0.03, (1 - t) ** 2 * damp);
      d[i] = low * Math.exp(-6.9 * t) * Math.min(1, i / (size * 0.02 * ctx.sampleRate));
    }
    for (const [ms, g] of [[11, 0.5], [17, 0.42], [23, 0.34], [31, 0.3], [43, 0.2], [58, 0.16]]) {
      const i = Math.floor(ctx.sampleRate * 0.001 * ms * size * (c ? 1.07 : 1));
      if (i < n) d[i] += g * (i % 2 ? 1 : -1);
    }
  }
  return ir;
}

async function fetchClip(name, ctx) {
  const file = await fetch(resolveAsset(`film/sound/${name}.mp3`));
  if (!file.ok) throw new Error(name);
  return ctx.decodeAudioData(await file.arrayBuffer());
}

export function createSound(screens = SCREENS.length, { makeContext = () => new AudioContext(), load = fetchClip } = {}) {
  const script = cues(screens),
    clips = {};
  let ctx, out, hallSend, corridorSend, beds;
  let last = 0,
    lastTime = 0,
    rattle = 0,
    walked = 0,
    stepped = 0,
    foot = 1,
    eye = null;

  const level = (v) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };
  const filter = (type, hz, q = 0.7) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  };
  const glide = (param, v, s = 0.08) => param.setTargetAtTime(v, ctx.currentTime, s);
  const place = (panner, [x, y, z]) => {
    if (panner.positionX) {
      glide(panner.positionX, x, 0.03);
      glide(panner.positionY, y, 0.03);
      glide(panner.positionZ, z, 0.03);
    } else panner.setPosition(x, y, z);
  };
  // Somewhere in the scene: heard directly, and through the room's echo.
  function spotAt(at) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 6;
    p.rolloffFactor = 0.9;
    if (p.positionX) [p.positionX.value, p.positionY.value, p.positionZ.value] = at;
    else p.setPosition(...at);
    p.connect(out);
    p.connect(hallSend);
    p.connect(corridorSend);
    return p;
  }

  function open() {
    ctx = makeContext();
    out = level(0);
    // Quiet rooms and hard hits in one film: hold the hits down, then make sure.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 6;
    limit.ratio.value = 5;
    limit.attack.value = 0.001;
    limit.release.value = 0.18;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.1) * 0.9);
    out.connect(limit).connect(ceiling).connect(ctx.destination);
    const echo = (ir) => {
      const send = level(0),
        verb = ctx.createConvolver();
      verb.buffer = ir;
      send.connect(verb).connect(out);
      return send;
    };
    hallSend = echo(room(ctx, 3.4, 1.6, 0.75));
    corridorSend = echo(room(ctx, 1.1, 0.5, 0.6));

    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate),
      data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hiss = () => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.start(0, Math.random() * 3);
      return src;
    };

    // The air in a big empty room, and the mains hum of its lights.
    const air = level(0),
      hum = level(0);
    hiss().connect(filter('lowpass', 190)).connect(air);
    hiss().connect(filter('bandpass', 420, 0.4)).connect(level(0.16)).connect(air);
    air.connect(out);
    for (const [hz, g] of [[100, 0.5], [200, 0.26], [300, 0.1], [400, 0.06], [600, 0.025]]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      osc.connect(level(g)).connect(hum);
      osc.start();
    }
    hum.connect(out);
    // Tyres skidding on the ring as the robot spins on the spot.
    const skid = level(0);
    hiss().connect(filter('bandpass', 1500, 2.2)).connect(skid);
    skid.connect(spotAt(robot(0.54)));
    // The cooling fan of the vaccine box: air through blades.
    const fan = level(0);
    hiss().connect(filter('bandpass', 620, 0.8)).connect(fan);
    fan.connect(spotAt([VACCINE.x, 1.6, VACCINE.z]));
    beds = { air, hum, skid, fan };

    for (const name of CLIPS)
      load(name, ctx)
        .then((buffer) => {
          if (!ctx) return;
          clips[name] = buffer;
          if (LOOPS[name]) startLoop(name);
        })
        .catch(() => {}); // a missing clip is simply not heard
  }

  // Motors run all the time, silently until something turns.
  function startLoop(name) {
    const run = (at, rate = 1) => {
      const src = ctx.createBufferSource(),
        tone = filter('lowpass', 6000),
        gain = level(0),
        spot = spotAt(at),
        [from, long] = LOOPS[name];
      src.buffer = clips[name];
      src.loop = true;
      src.loopStart = from;
      src.loopEnd = from + long;
      src.playbackRate.value = rate;
      src.connect(tone).connect(gain).connect(spot);
      src.start(0, from + Math.random() * long);
      return { src, tone, gain, spot };
    };
    // Three wheels a side share a motor voice, slightly out of tune with the other side.
    if (name === 'motor') Object.assign(beds, { left: run(robot(0)), right: run(robot(0)), rival: run(robot(0)) });
    if (name === 'gear') beds.gears = run(robot(0));
    if (name === 'drive') Object.assign(beds, { table: run([0, 0.2, 0], 0.55), cooler: run([VACCINE.x, 1.6, VACCINE.z], 0.7) });
  }

  function hit(names, gain, at, rate = 1, delay = 0) {
    const buffer = clips[Array.isArray(names) ? pick(names) : names];
    if (!buffer) return;
    const src = ctx.createBufferSource(),
      g = level(gain);
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(g);
    if (at) g.connect(spotAt(at));
    else {
      g.connect(out);
      g.connect(hallSend);
    }
    src.start(ctx.currentTime + delay);
  }

  function footstep(speed) {
    const buffer = clips[pick(['step1', 'step2', 'step3'])];
    if (!buffer) return;
    foot = -foot;
    const src = ctx.createBufferSource(),
      g = level(vary(0.5, 0.2) * clamp(0.6 + speed * 0.08, 0.6, 1)),
      pan = ctx.createStereoPanner();
    src.buffer = buffer;
    src.playbackRate.value = vary(foot > 0 ? 0.84 : 0.79, 0.05);
    pan.pan.value = foot * 0.14;
    src.connect(filter('lowpass', 3800)).connect(g).connect(pan).connect(out);
    pan.connect(hallSend);
    pan.connect(corridorSend);
    src.start();
  }

  function listen(camera, dt) {
    const l = ctx.listener,
      m = camera.matrixWorld.elements,
      { x, y, z } = camera.position;
    const face = [-m[8], -m[9], -m[10], m[4], m[5], m[6]];
    if (l.positionX) {
      glide(l.positionX, x, 0.02);
      glide(l.positionY, y, 0.02);
      glide(l.positionZ, z, 0.02);
      ['forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].forEach((k, i) => glide(l[k], face[i], 0.02));
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(...face);
    }
    const moved = eye ? Math.hypot(x - eye[0], z - eye[2]) : 0;
    eye = [x, y, z];
    return moved > 3 ? 0 : moved / dt; // a cut is not a walk
  }

  function frame({ p, whir, skid = 0, apart = 0, camera, calm }) {
    if (!ctx || !beds) return;
    const now = ctx.currentTime,
      dt = clamp(now - lastTime, 0.004, 0.2);
    lastTime = now;
    const walk = camera ? listen(camera, dt) : 0,
      on = p > last && p - last < 0.02;

    const lit = smooth(p, 0.72, 0.8),
      away = smooth(p, 1.31, 1.34) * (p < 1.5 ? 1 : 0); // inside the archive
    glide(hallSend.gain, 0.42 * (1 - away * 0.85), 0.2);
    glide(corridorSend.gain, 0.4 * away, 0.2);
    glide(beds.air.gain, 0.036 + lit * 0.018, 0.4);
    glide(beds.hum.gain, 0.0012 + lit * 0.0022 + (p > 0.93 && p < 1.3 ? 0.0016 : 0), 0.4);

    // Six geared motors: pitch follows the wheels, and pushing the rival drags
    // the pitch down and opens the sound up.
    const speed = clamp(whir / 9, 0, 1.5),
      push = smooth(p, matchTime('hit') - 0.001, matchTime('hit') + 0.004) * (1 - smooth(p, matchTime('over'), matchTime('land'))),
      run = smooth(speed, 0.01, 0.16),
      at = robot(p);
    [beds.left, beds.right].forEach((v, i) => {
      if (!v) return;
      glide(v.src.playbackRate, (0.5 + speed * 0.62) * (1 - push * 0.14) * (i ? 1.021 : 0.987), 0.05);
      glide(v.gain.gain, run * (0.12 + speed * 0.17 + push * 0.1), 0.05);
      glide(v.tone.frequency, 1600 + speed * 4200 + push * 3000, 0.06);
      place(v.spot, [at[0] + (i ? 0.9 : -0.9), at[1], at[2]]);
    });
    if (beds.gears) {
      glide(beds.gears.src.playbackRate, 0.6 + speed * 0.4, 0.06);
      glide(beds.gears.gain.gain, run * (0.07 + push * 0.16), 0.06);
      place(beds.gears.spot, at);
    }
    // The rival answers with its own motors until it is out.
    if (beds.rival) {
      const fights = smooth(p, 0.585, 0.605) * (1 - smooth(p, matchTime('rest') - 0.006, matchTime('rest'))),
        o = rivalAt(p);
      glide(beds.rival.gain.gain, fights * 0.18, 0.06);
      glide(beds.rival.src.playbackRate, 0.66 + o.air * 0.7, 0.06); // wheels run free in the air
      if (fights) place(beds.rival.spot, [o.x, 0.6, o.z]);
    }
    glide(beds.skid.gain, clamp(skid / 9, 0, 1) * 0.1, 0.05);
    const near = smooth(p, 0.84, 0.88) * (1 - smooth(p, 0.93, 0.965));
    glide(beds.fan.gain, near * 0.07, 0.2);
    if (beds.cooler) glide(beds.cooler.gain.gain, near * 0.05, 0.2);
    // The stand under the robot, holding it up while it hangs apart.
    if (beds.table) glide(beds.table.gain.gain, calm ? 0 : apart * 0.05, 0.3);

    if (on) {
      for (const [when, play] of script) if (last < when && p >= when) play(hit);
      // Metal chattering against metal while the two robots push.
      if (push > 0.3 && now > rattle) {
        rattle = now + vary(0.11, 0.5);
        hit(['metal1', 'metal2', 'metal3'], vary(0.2, 0.5), contact(p), vary(1.05, 0.25));
      }
    }
    // Someone is carrying the camera.
    const strolls = (p > SCENES.orbit[0] && p < 0.235) || (p > SCENES.walk[0] && p < 1.47);
    walked = strolls ? walked + walk * dt : 0;
    if (strolls && !calm && walk > 0.35 && walked > 1.5 && now - stepped > vary(0.47, 0.05)) {
      stepped = now;
      walked = 0;
      footstep(walk);
    }
    last = p;
  }

  // The match a visitor drives: the same motors and blows, placed by what
  // happens instead of by the film. robots: { at, speed, skid, air } each.
  function match({ us, rival, push, camera }) {
    if (!ctx || !beds) return;
    const now = ctx.currentTime,
      dt = clamp(now - lastTime, 0.004, 0.2);
    lastTime = now;
    listen(camera, dt);
    glide(hallSend.gain, 0.42, 0.2);
    glide(beds.air.gain, 0.05, 0.4);
    glide(beds.hum.gain, 0.003, 0.4);
    const speed = clamp(us.speed / 9, 0, 1.5),
      run = smooth(speed, 0.01, 0.16);
    [beds.left, beds.right].forEach((v, i) => {
      if (!v) return;
      glide(v.src.playbackRate, (0.5 + speed * 0.62) * (1 - push * 0.14) * (i ? 1.021 : 0.987), 0.05);
      glide(v.gain.gain, run * (0.12 + speed * 0.17 + push * 0.1), 0.05);
      glide(v.tone.frequency, 1600 + speed * 4200 + push * 3000, 0.06);
      place(v.spot, us.at);
    });
    if (beds.gears) {
      glide(beds.gears.src.playbackRate, 0.6 + speed * 0.4, 0.06);
      glide(beds.gears.gain.gain, run * (0.07 + push * 0.16), 0.06);
      place(beds.gears.spot, us.at);
    }
    if (beds.rival) {
      const theirs = clamp(rival.speed / 9, 0, 1.5);
      glide(beds.rival.gain.gain, smooth(theirs, 0.01, 0.16) * 0.18, 0.06);
      glide(beds.rival.src.playbackRate, 0.45 + theirs * 0.6, 0.06);
      place(beds.rival.spot, rival.at);
    }
    glide(beds.skid.gain, clamp(us.skid / 3, 0, 1) * 0.1, 0.05);
    if (push > 0.3 && now > rattle) {
      rattle = now + vary(0.11, 0.5);
      hit(['metal1', 'metal2', 'metal3'], vary(0.2, 0.5), us.at, vary(1.05, 0.25));
    }
  }

  return {
    match,
    /** A blow, `hard` 0..1, or a robot landing on the floor. */
    strike(kind, at, hard = 1) {
      if (!ctx) return;
      if (kind === 'land') {
        hit('drop', 2 * hard, at, 0.75);
        hit('crash', 1.4 * hard, at, 0.75);
        hit('metal1', 0.8 * hard, at, 0.8, 0.12);
      } else {
        hit('crash', 1.6 * hard, at, 0.85);
        hit('ring2', 0.9 * hard, at, 0.8);
        hit('metal2', 1.1 * hard, at, vary(0.75, 0.1), 0.02);
      }
    },
    // Resolves to whether sound is now on; browsers may refuse.
    async set(on) {
      if (!on && !ctx) return false;
      if (!ctx) open();
      if (on) await ctx.resume();
      if (!ctx) return false; // the film closed while the browser was deciding
      glide(out.gain, on ? 1.5 : 0, 0.15);
      return on && ctx.state === 'running';
    },
    frame(state) {
      if (ctx) frame(state);
      else last = state.p;
    },
    hush(hidden) {
      if (!ctx) return;
      if (hidden) ctx.suspend();
      else ctx.resume();
    },
    close() {
      ctx?.close?.();
      ctx = null;
    },
  };
}
