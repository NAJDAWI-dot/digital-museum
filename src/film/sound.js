// The film's soundtrack, made in the browser: room tone, the robot's motors and
// a few hits on the cut. Nothing is created until a visitor turns sound on.

// [film time, sound] — played when the film passes that moment going forwards.
const HITS = [
  [0.012, 'clunk'],
  [0.605, 'crash'],
  [0.687, 'crash'],
  ...Array.from({ length: 9 }, (_, i) => [0.728 + i * 0.0085, 'switch']),
  ...Array.from({ length: 4 }, (_, i) => [0.938 + i * 0.007, 'switch']),
  [1.499, 'swell'],
];

export function createSound() {
  let ctx,
    out,
    motor,
    motorGain,
    noise,
    last = 0;

  function open() {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    out.connect(limit).connect(ctx.destination);

    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Room tone: a low hum and air.
    const air = ctx.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    air.connect(filter('lowpass', 260)).connect(level(0.09)).connect(out);
    air.start();
    for (const [hz, gain] of [
      [55, 0.05],
      [82.6, 0.028],
      [110.4, 0.012],
    ]) {
      const hum = ctx.createOscillator();
      hum.frequency.value = hz;
      hum.connect(level(gain)).connect(out);
      hum.start();
    }

    // Motors: silent until the wheels turn.
    motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motorGain = level(0);
    motor.connect(filter('lowpass', 900)).connect(motorGain).connect(out);
    motor.start();
  }

  const level = (v) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };
  const filter = (type, hz) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    return f;
  };

  function burst(type, hz, peak, seconds) {
    const src = ctx.createBufferSource(),
      g = level(peak);
    src.buffer = noise;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    src.connect(filter(type, hz)).connect(g).connect(out);
    src.start();
    src.stop(ctx.currentTime + seconds);
  }
  function thud(from, to, peak, seconds) {
    const osc = ctx.createOscillator(),
      g = level(peak);
    osc.frequency.value = from;
    osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + seconds);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(g).connect(out);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }
  const play = {
    clunk() {
      burst('bandpass', 900, 0.35, 0.12);
      thud(120, 50, 0.4, 0.3);
    },
    crash() {
      burst('lowpass', 2400, 0.5, 0.25);
      thud(95, 32, 0.7, 0.6);
    },
    switch() {
      burst('bandpass', 1800, 0.14, 0.06);
      thud(150, 90, 0.12, 0.12);
    },
    swell() {
      burst('lowpass', 700, 0.3, 2.2);
    },
  };

  return {
    // Resolves to whether sound is now on; browsers may refuse.
    async set(on) {
      if (!on && !ctx) return false;
      if (!ctx) open();
      if (on) await ctx.resume();
      out.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.15);
      return on && ctx.state === 'running';
    },
    frame({ p, whir }) {
      if (ctx) {
        const speed = Math.min(1, whir / 14);
        motor.frequency.setTargetAtTime(48 + speed * 150, ctx.currentTime, 0.06);
        motorGain.gain.setTargetAtTime(speed > 0.01 ? 0.03 + speed * 0.09 : 0, ctx.currentTime, 0.08);
        if (p > last && p - last < 0.02) for (const [at, name] of HITS) if (last < at && p >= at) play[name]();
      }
      last = p;
    },
    hush(hidden) {
      if (!ctx) return;
      if (hidden) ctx.suspend();
      else ctx.resume();
    },
    close() {
      ctx?.close();
      ctx = null;
    },
  };
}
