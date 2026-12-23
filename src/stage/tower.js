// What lies behind the whole page: the museum as one tall round tower. The
// visitor sinks through its floors as they scroll, past lit alcoves, a double
// spiral stair, hanging lamps and, by each room, something that belongs there.
// Only the few floors around the visitor exist; they are reused all the way down.
import * as THREE from 'three';
import { framed, gear, softSpot } from './parts';

const { sin, cos, PI } = Math;
const R = 11, // the wall
  FLOOR = 7, // height of one storey
  LOOP = FLOOR * 2, // the stairs come round to the same place every two storeys
  BAYS = 14,
  SINK = 3.5; // how far down one screenful of scrolling goes
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const yawAt = (y) => y * 0.075;
const noise = (n) => {
  const v = sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

// The colour of the light in each room, and what hangs there.
const ROOMS = {
  hero: 0xffc98a,
  gallery: 0xffb866,
  toolkit: 0xb4ccff,
  workshop: 0xa4c0ff,
  career: 0xffb060,
  volunteering: 0xffa45c,
  contact: 0xffd7a0,
};

function instanced(parent, geometry, material, places, paint) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length);
  const o = new THREE.Object3D();
  places.forEach(([x, y, z, turn = 0, tilt = 0], i) => {
    o.position.set(x, y, z);
    o.rotation.set(tilt, turn, 0, 'YXZ');
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (paint) mesh.setColorAt(i, paint);
  });
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
// On the wall (or `r` from the middle) at an angle, facing the middle.
const at = (a, y, r) => [sin(a) * r, y, cos(a) * r, a + PI];

function alcoveLight() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 224;
  const g = c.getContext('2d');
  g.beginPath();
  g.moveTo(4, 224);
  g.lineTo(4, 64);
  g.arc(64, 64, 60, PI, 0);
  g.lineTo(124, 224);
  g.clip();
  const lamp = g.createRadialGradient(64, 26, 4, 64, 60, 190);
  lamp.addColorStop(0, 'rgb(255,226,170)');
  lamp.addColorStop(0.28, 'rgb(170,112,52)');
  lamp.addColorStop(0.7, 'rgb(52,32,14)');
  lamp.addColorStop(1, 'rgb(14,9,5)');
  g.fillStyle = lamp;
  g.fillRect(0, 0, 128, 224);
  // Something on a plinth, seen against the light.
  g.fillStyle = 'rgba(8,6,4,.92)';
  g.fillRect(40, 168, 48, 56);
  g.fillRect(35, 162, 58, 8);
  g.fillRect(38, 134, 52, 14);
  g.fillRect(44, 122, 40, 9);
  g.beginPath();
  for (const x of [46, 64, 82]) g.arc(x, 152, 9, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function tower(kit, { prints = [] }) {
  const { lite } = kit;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(52, 1, 0.1, 80);
  scene.fog = new THREE.Fog(0x0b0a09, 7, 23);
  const stone = new THREE.MeshLambertMaterial({ color: 0x3a3027 }),
    dark = new THREE.MeshLambertMaterial({ color: 0x1d1814 }),
    brass = new THREE.MeshBasicMaterial({ color: 0xa67a3c }),
    glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc880).multiplyScalar(1.5) });
  const warm = new THREE.PointLight(0xffc98a, 70, 24, 1.3);
  scene.add(warm, new THREE.HemisphereLight(0xffe4c0, 0x120d08, 0.5));

  // ---------- the storeys that repeat ----------
  const shaft = new THREE.Group();
  scene.add(shaft);
  const levels = [-2, -1, 0, 1, 2],
    bays = Array.from({ length: BAYS }, (_, i) => (i / BAYS) * PI * 2),
    half = PI / BAYS;
  const cells = levels.flatMap((l) => bays.map((a, i) => ({ l, a, i })));
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.55, R + 0.55, FLOOR * 6, 56, 1, true), dark);
  wall.material = dark.clone();
  wall.material.side = THREE.BackSide;
  shaft.add(wall);
  instanced(shaft, new THREE.CylinderGeometry(0.3, 0.34, FLOOR, 10), stone, cells.map(({ l, a }) => at(a + half, l * FLOOR + FLOOR / 2, R - 0.1)));
  instanced(shaft, new THREE.BoxGeometry(0.95, 0.34, 0.95), stone, cells.map(({ l, a }) => at(a + half, l * FLOOR + FLOOR - 0.75, R - 0.1)));
  // The arch over each alcove: a line of light, and a thicker moulding.
  const span = 1.72,
    spring = 3.2;
  const curve = new THREE.CurvePath(),
    P = (x, y) => new THREE.Vector3(x, y, 0);
  class Arc extends THREE.Curve {
    getPoint(t) {
      return P(cos(PI * (1 - t)) * span, spring + sin(PI * (1 - t)) * span);
    }
  }
  curve.add(new THREE.LineCurve3(P(-span, 0.2), P(-span, spring)));
  curve.add(new Arc());
  curve.add(new THREE.LineCurve3(P(span, spring), P(span, 0.2)));
  instanced(shaft, new THREE.TubeGeometry(curve, lite ? 24 : 40, 0.13, 5), stone, cells.map(({ l, a }) => at(a, l * FLOOR + 0.3, R - 0.25)));
  instanced(shaft, new THREE.TubeGeometry(curve, lite ? 24 : 40, 0.026, 4), brass, cells.map(({ l, a }) => at(a, l * FLOOR + 0.3, R - 0.42)));
  const alcoves = instanced(
    shaft,
    new THREE.PlaneGeometry(span * 2, 4.9),
    new THREE.MeshBasicMaterial({ map: alcoveLight(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    cells.map(({ l, a }) => at(a, l * FLOOR + 2.75, R + 0.2)),
    new THREE.Color(1, 1, 1),
  );
  // Balconies: a ledge, its edge of light, a rail on slim posts.
  const ring = (r, tube, mat, y) =>
    levels.forEach((l) => {
      const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 5, 90), mat);
      o.rotation.x = PI / 2;
      o.position.y = l * FLOOR + y;
      shaft.add(o);
    });
  levels.forEach((l) => {
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(R - 1.3, R - 1.15, 0.36, 64, 1, true), new THREE.MeshLambertMaterial({ color: 0x4a3c2e, side: THREE.BackSide }));
    slab.position.y = l * FLOOR + 0.12;
    const deck = new THREE.Mesh(new THREE.RingGeometry(R - 1.3, R + 0.5, 64), new THREE.MeshLambertMaterial({ color: 0x2a221a, side: THREE.DoubleSide }));
    deck.rotation.x = -PI / 2;
    deck.position.y = l * FLOOR + 0.28;
    shaft.add(slab, deck);
  });
  ring(R - 1.32, 0.02, glow, -0.04);
  ring(R - 1.25, 0.035, brass, 1.25);
  const posts = lite ? 56 : 112;
  instanced(
    shaft,
    new THREE.BoxGeometry(0.03, 0.98, 0.03),
    brass,
    levels.flatMap((l) => Array.from({ length: posts }, (_, i) => at((i / posts) * PI * 2, l * FLOOR + 0.76, R - 1.25))),
  );

  // ---------- two stairs winding round each other ----------
  const stairs = new THREE.Group();
  scene.add(stairs);
  const STEPS = 46,
    inner = 5.5,
    outer = 7.3,
    around = (y, side) => (y / LOOP) * PI * 2 + side * PI;
  const treads = [];
  for (const side of [0, 1])
    for (let i = -STEPS * 1.5; i < STEPS * 1.5; i++) {
      const y = (i / STEPS) * LOOP;
      treads.push(at(around(y, side), y, (inner + outer) / 2));
    }
  instanced(stairs, new THREE.BoxGeometry(0.98, 0.13, outer - inner), stone, treads);
  class Helix extends THREE.Curve {
    constructor(r, side, lift) {
      super();
      Object.assign(this, { r, side, lift });
    }
    getPoint(t) {
      const y = (t - 0.5) * LOOP * 3,
        a = around(y, this.side);
      return new THREE.Vector3(sin(a) * this.r, y + this.lift, cos(a) * this.r);
    }
  }
  for (const side of [0, 1]) {
    const run = (r, lift, size, mat) => stairs.add(new THREE.Mesh(new THREE.TubeGeometry(new Helix(r, side, lift), lite ? 130 : 220, size, 5), mat));
    run(inner, 1.05, 0.036, brass);
    run(inner, -0.02, 0.022, glow);
    run(outer, 1.05, 0.03, brass);
    run(inner, -0.16, 0.13, dark);
  }
  instanced(stairs, new THREE.BoxGeometry(0.022, 1.05, 0.022), brass, treads.map(([, y], i) => at(around(y, i < STEPS * 3 ? 0 : 1), y + 0.52, inner)));

  // ---------- lamps on long cables ----------
  const lamps = new THREE.Group();
  scene.add(lamps);
  const hung = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * PI * 2 + noise(i) * 0.5,
      r = 3.6 + noise(i + 20) * 1.5,
      y = (i / 9) * LOOP * 1 + noise(i + 40) * 1.5;
    return [sin(a) * r, y, cos(a) * r];
  });
  const bulbs = [-1, 0, 1].flatMap((n) => hung.map(([x, y, z]) => [x, y + n * LOOP, z]));
  instanced(lamps, new THREE.SphereGeometry(0.075, 14, 10), glow, bulbs);
  instanced(lamps, new THREE.ConeGeometry(0.17, 0.15, 16, 1, true), brass, bulbs.map(([x, y, z]) => [x, y + 0.11, z]));
  instanced(lamps, new THREE.BoxGeometry(0.008, LOOP, 0.008), dark, bulbs.map(([x, y, z]) => [x, y + 0.15 + LOOP / 2, z]));
  const halo = (size, color, opacity) => new THREE.PointsMaterial({ map: softSpot(), color, size, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const halos = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bulbs.flat(), 3)), halo(1.9, 0xffb760, 0.42));
  halos.frustumCulled = false;
  lamps.add(halos);

  // Dust close by, which passes faster than the page itself.
  const TALL = 9,
    motes = Array.from({ length: lite ? 40 : 120 }, (_, i) => [(noise(i) - 0.5) * 9, noise(i + 300) * TALL, (noise(i + 600) - 0.5) * 9]);
  const drift = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(motes.flat(), 3)), halo(0.045, 0xffdca8, 0.75));
  drift.frustumCulled = false;
  scene.add(drift);

  // ---------- the top and the bottom of the tower ----------
  const dome = new THREE.Group();
  for (let i = 0; i < BAYS; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.11, 5, 26, PI / 2.25), i % 2 ? stone : brass);
    rib.rotation.y = (i / BAYS) * PI * 2;
    dome.add(rib);
  }
  const eye = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe3b4).multiplyScalar(1.6), fog: false }));
  eye.rotation.x = PI / 2;
  eye.position.y = R * 0.98;
  const day = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, R * 0.95, 0], 3)), halo(15, 0xffc27a, 0.5));
  dome.add(eye, day);
  scene.add(dome);
  const ground = new THREE.Group();
  const face = document.createElement('canvas');
  face.width = face.height = 1024;
  inlay(face.getContext('2d'));
  const map = new THREE.CanvasTexture(face);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R + 0.5, 72), new THREE.MeshBasicMaterial({ map }));
  disc.rotation.x = -PI / 2;
  ground.add(disc);
  scene.add(ground);

  // ---------- one thing for each room ----------
  const props = [];
  // `side`: -1 left, 1 right; `up`: storeys' worth of lift from the room's middle.
  const prop = (room, share, side, dist, up, make) => {
    const o = make();
    scene.add(o);
    props.push({ room, share, side, dist, up, o });
    return o;
  };
  const gold = new THREE.MeshStandardMaterial({ color: 0xb98a4a, roughness: 0.4, metalness: 0.7, emissive: 0x2a1a07 });
  const wheels = [];
  const wheel = (n, size, x, y, way, parent) => {
    const g = new THREE.Mesh(gear(n), gold);
    g.scale.setScalar(size);
    g.position.set(x, y, 0);
    wheels.push([g, way]);
    parent.add(g);
  };
  const orbits = [];
  const armillary = (size) => {
    const g = new THREE.Group();
    [1, 0.86, 0.72].forEach((r, i) => {
      const o = new THREE.Mesh(new THREE.TorusGeometry(size * r, 0.03, 6, 80), i === 1 ? glow : brass);
      orbits.push([o, i]);
      g.add(o);
    });
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.2, 1), gold));
    return g;
  };
  prop('featured', 0.5, 1, 6, 0, () => armillary(1.2));
  prop('gallery', 0.62, -1, 6, 0, () => armillary(1));
  for (const [room, share, side] of [['toolkit', 0.35, 1], ['workshop', 0.5, -1]])
    prop(room, share, side, 7.6, 0, () => {
      const g = new THREE.Group();
      wheel(20, 1.15, 0, 0, 1, g);
      wheel(12, 1.15, 2.42 * side * -1, 1.0, -20 / 12, g);
      wheel(10, 1.15, 1.2 * side, 2.2, -2, g);
      return g;
    });
  const candle = (radius, n) => {
    const g = new THREE.Group();
    [1, 0.66, 0.34].forEach((k, i) => {
      const o = new THREE.Mesh(new THREE.TorusGeometry(radius * k, 0.035, 6, 60), brass);
      o.rotation.x = PI / 2;
      o.position.y = i * 0.55;
      g.add(o);
    });
    const lights = [1, 0.66, 0.34].flatMap((k, i) => Array.from({ length: Math.round(n * k) }, (_, j) => {
      const a = (j / Math.round(n * k)) * PI * 2;
      return [sin(a) * radius * k, i * 0.55 + 0.12, cos(a) * radius * k];
    }));
    instanced(g, new THREE.SphereGeometry(0.05, 8, 6), glow, lights);
    const shine = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lights.flat(), 3)), halo(0.8, 0xffb760, 0.4));
    g.add(shine);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.02, 12, 0.02), dark);
    rod.position.y = 7.1;
    g.add(rod);
    return g;
  };
  prop('testimonials', 0.5, 0.2, 7.5, 0.9, () => candle(2, 22));
  prop('contact', 0.5, -0.6, 7, 1, () => candle(1.7, 20));
  // Photographs drifting down the archive.
  const shots = (await Promise.all(prints.slice(0, lite ? 4 : 8).map((p) => kit.picture(p, 384).catch(() => null)))).filter(Boolean);
  const loose = [];
  shots.forEach((t, i) =>
    loose.push(prop(i % 3 === 0 ? 'career' : 'volunteering', 0.12 + (i / shots.length) * 0.8, i % 2 ? 1 : -1, 5 + (i % 3), 0, () => {
      const f = framed(t, 1.5);
      f.traverse((o) => o.material?.map && (o.material.color.setScalar(0.42)));
      return f;
    })),
  );

  // ---------- moving through it ----------
  const tint = new THREE.Color(ROOMS.hero),
    goal = new THREE.Color(),
    shade = new THREE.Color();
  let y = null,
    level = null,
    tick = 0,
    rooms = [],
    bottom = 0;
  function survey(high) {
    const top = window.scrollY;
    rooms = [...document.querySelectorAll('main > section[id]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, from: (r.top + top) / high, size: r.height / high };
    });
    bottom = -Math.max(1, document.documentElement.scrollHeight / high - 1) * SINK;
  }
  return {
    scene,
    camera,
    exposure: 1,
    pose(s) {
      if (tick++ % 40 === 0) survey(s.h);
      const down = s.calm ? 0 : window.scrollY / s.h,
        want = -down * SINK;
      y = y === null ? want : lerp(y, want, 1 - Math.exp(-s.dt * 14));
      const yaw = yawAt(y) + s.px * 0.07;
      const nearTop = 1 - clamp(-y / 4.5, 0, 1),
        nearEnd = 1 - clamp((y - bottom) / 5, 0, 1);
      const pitch = nearTop * 0.3 - nearEnd * 0.34 + s.py * 0.05;
      camera.position.set(-sin(yaw) * 2.2 + sin(s.t * 0.1) * 0.08, y + sin(s.t * 0.23) * 0.05, -cos(yaw) * 2.2);
      camera.lookAt(camera.position.x + sin(yaw), y + pitch, camera.position.z + cos(yaw));
      warm.position.set(sin(yaw) * 1.5, y + 2.4, cos(yaw) * 1.5);

      // Bring the repeating storeys to where the visitor is.
      const now = Math.round(y / FLOOR);
      if (now !== level) {
        level = now;
        shaft.position.y = now * FLOOR - 2;
        cells.forEach(({ l, i }, n) => {
          const lit = noise((now + l) * 31.7 + i * 7.3);
          alcoves.setColorAt(n, shade.setScalar(lit > 0.42 ? 0.35 + lit * 0.75 : 0.07));
        });
        alcoves.instanceColor.needsUpdate = true;
        const loop = Math.round(y / LOOP) * LOOP;
        stairs.position.y = loop;
        lamps.position.y = loop;
      }
      dome.position.y = 2.4;
      stairs.visible = y > bottom - 50;
      ground.position.y = bottom - 3.6;
      const p = drift.geometry.attributes.position;
      motes.forEach(([, my], i) => p.setY(i, y - TALL / 2 + ((((my - y + s.t * 0.05) % TALL) + TALL) % TALL)));
      p.needsUpdate = true;

      // Rooms: their own light, and their own things on either side of the page.
      const middle = down + 0.5,
        here = rooms.findLast((r) => r.from <= middle && ROOMS[r.id]);
      tint.lerp(goal.set(ROOMS[here?.id] ?? ROOMS.hero), 1 - Math.exp(-s.dt * 1.6));
      warm.color.copy(tint);
      const reach = Math.atan(Math.tan((camera.fov * PI) / 360) * s.aspect);
      for (const it of props) {
        const room = rooms.find((r) => r.id === it.room);
        it.o.visible = false;
        if (!room) continue;
        const home = -(room.from + room.size * it.share - 0.5) * SINK;
        if (Math.abs(home - y) > 8) continue;
        it.o.visible = true;
        const a = yawAt(home) - it.side * reach * 0.74;
        it.o.position.set(sin(a) * it.dist, home + it.up, cos(a) * it.dist);
        it.o.rotation.y = a + PI;
      }
      loose.forEach((o, i) => (o.rotation.z = sin(s.t * 0.4 + i) * 0.05 + (i % 2 ? 0.07 : -0.07)));
      for (const [g, way] of wheels) g.rotation.z = way * (y * 0.75 + s.t * 0.05);
      for (const [o, i] of orbits) o.rotation.set(1.1 + y * 0.22 * (i + 1), s.t * 0.1 * (i + 1) + i, 0);
    },
  };
}

// A compass rose in brass, set into the ground floor.
function inlay(g) {
  const C = 512;
  g.fillStyle = '#0c0a08';
  g.fillRect(0, 0, 1024, 1024);
  g.translate(C, C);
  g.strokeStyle = '#8d6a38';
  for (const [r, w] of [[500, 3], [470, 1.5], [330, 2], [318, 1], [120, 2]]) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
  }
  for (let i = 0; i < 72; i++) {
    g.save();
    g.rotate((i / 72) * PI * 2);
    g.lineWidth = i % 6 ? 1 : 3;
    g.beginPath();
    g.moveTo(0, -470);
    g.lineTo(0, i % 6 ? -484 : -500);
    g.stroke();
    g.restore();
  }
  for (let i = 0; i < 16; i++) {
    const long = i % 2 ? 230 : i % 4 ? 330 : 460;
    g.save();
    g.rotate((i / 16) * PI * 2);
    for (const s of [-1, 1]) {
      g.fillStyle = s < 0 ? '#a87d42' : '#3b2a15';
      g.beginPath();
      g.moveTo(0, -long);
      g.lineTo(s * 34, -90);
      g.lineTo(0, 0);
      g.fill();
    }
    g.restore();
  }
  // Dark towards the walls.
  const v = g.createRadialGradient(0, 0, 60, 0, 0, 512);
  v.addColorStop(0, 'rgba(12,10,8,.15)');
  v.addColorStop(1, 'rgba(12,10,8,.85)');
  g.fillStyle = v;
  g.fillRect(-C, -C, 1024, 1024);
}
