// The museum's 3D exhibits. Each is async (kit, data, live) => { scene, camera,
// pose(state), targets? }; the engine calls pose before every frame with the
// state it keeps: seen (0..1 as the exhibit crosses the screen), past (0..1 as it
// scrolls off the top), px/py (pointer,
// -1..1), turn (how far it was dragged), held, t, dt, aspect.
import * as THREE from 'three';
import { GOLD, beam, fadeOut, framed, gear, initials, kiosk, laptop, monitor, onEasel, pillar, plinth, pool, toolFor, words } from './parts';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const ease = (dt, k = 5) => 1 - Math.exp(-dt * k);

function set(fov = 30) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 120);
  const lamp = (color, power, x, y, z, angle = 0.5) => {
    const l = new THREE.SpotLight(color, power, 60, angle, 0.6, 1.4);
    l.position.set(x, y, z);
    scene.add(l, l.target);
    return l;
  };
  return { scene, camera, lamp };
}
function dustIn(scene, n, w, h, d) {
  const home = Float32Array.from({ length: n * 3 }, (_, i) => (Math.random() - (i % 3 === 1 ? 0 : 0.5)) * [w, h, d][i % 3]);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(home, 3));
  const dust = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xffdca8, size: 0.022, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  scene.add(dust);
  return dust;
}
// Stand the borrowed robot in a scene.
function stand(bot, parent, { x = 0, y = 0, z = 0, turn = 0, scale = 1, apart = 0, roll = 0, eyes = 0.5 } = {}) {
  if (bot.root.parent !== parent) parent.add(bot.root);
  bot.root.position.set(x, y + apart * 0.55 * scale, z);
  bot.root.rotation.set(0, turn, 0);
  bot.root.scale.setScalar(scale);
  bot.explode(apart);
  bot.roll(roll, roll);
  bot.lensMaterial.emissiveIntensity = eyes;
}

// ---------- the hero: the sumo robot on a lit plinth ----------
export async function hero(kit, { portrait }) {
  const { scene, camera, lamp } = set(29);
  const [bot, photo] = await Promise.all([kit.robot(), portrait ? kit.picture(portrait, 800).catch(() => null) : null]);
  lamp(0xfff0dc, 150, 2.5, 9, 4, 0.4);
  lamp(0x9db8ff, 60, -6, 4, -6);
  lamp(0xffd9b0, 34, 6, 2.5, 5);
  const base = plinth(2.15, 0.42);
  scene.add(base, pool(9, 0xffc070, 0.2));
  const shade = pool(4.2, 0x000000, 0.75, true);
  shade.position.y = 0.425;
  const shaft = beam(0.5, 2.3, 7.5, 0.3);
  shaft.position.set(0.35, 4.1, 0);
  shaft.rotation.z = 0.05;
  scene.add(shade, shaft);
  const dust = dustIn(scene, kit.lite ? 40 : 110, 5, 5, 4);
  // The curator's portrait hangs behind the robot; his initials keep its place
  // until there is a photo.
  const hung = framed(photo ?? initials(), 3.35);
  hung.position.set(0, 4.15, -1.9);
  hung.rotation.x = 0.06;
  const wash = lamp(0xffe2b8, 90, 0, 8, 3.5, 0.34);
  wash.target.position.set(0, 3.9, -1.9);
  scene.add(hung);
  return {
    scene,
    camera,
    pose(s) {
      // Whole at the top of the page, in pieces as the visitor walks on.
      const apart = ss(s.past, 0.02, 0.6);
      stand(bot, scene, { y: 0.42, turn: -0.55 + s.t * 0.22 + s.turn * 5, apart, roll: s.turn * 9, eyes: 0.5 + apart });
      shade.material.opacity = 0.75 - apart * 0.45;
      dust.rotation.y = s.t * 0.03;
      const far = 12.2 * Math.max(1, 0.95 / s.aspect) + apart * 1.5;
      camera.position.set(s.px * 0.9, 3 + s.py * 0.5 + apart * 0.5, far);
      camera.lookAt(0, 2.72 + apart * 0.5, 0);
      hung.rotation.y = s.px * 0.12 + Math.sin(s.t * 0.5) * 0.03;
      hung.position.y = 4.15 + s.past * 1.6;
    },
  };
}

// ---------- take it apart: the robot in the visitor's hands ----------
// live.current: { part: key | null, apart: 0..1 }
const PART_OF = { shell: 'body', chassis: 'body', wheelsL: 'wheels', wheelsR: 'wheels', motorsL: 'motors', motorsR: 'motors' };
export async function bench(kit, _, live) {
  const { scene, camera, lamp } = set(30);
  const bot = await kit.robot();
  lamp(0xfff0dc, 95, 2.5, 9, 5, 0.5);
  lamp(0x9db8ff, 60, -6, 4, -6, 0.6);
  lamp(0xffd9b0, 30, 6, 2.5, 5, 0.6);
  scene.add(new THREE.HemisphereLight(0xffe9cf, 0x1a120a, 0.5));
  const turner = new THREE.Group();
  scene.add(turner);
  const floor = pool(7, 0xffc070, 0.16);
  floor.position.y = -1.7;
  scene.add(floor);
  // While one part is looked at, the others step back into the dark. Materials
  // are shared between parts, so each gets a dark twin to wear meanwhile.
  const twins = new Map(),
    pieces = [];
  for (const [name, g] of Object.entries(bot.parts))
    g.traverse((m) => {
      if (!m.isMesh) return;
      if (!twins.has(m.material)) {
        const dark = m.material.clone();
        dark.color.multiplyScalar(0.1);
        dark.envMapIntensity = 0.25;
        dark.emissiveIntensity = 0;
        twins.set(m.material, dark);
      }
      pieces.push({ m, key: PART_OF[name] ?? name, own: m.material, dark: twins.get(m.material) });
    });
  const wear = (part) => {
    for (const p of pieces) p.m.material = !part || p.key === part ? p.own : p.dark;
  };
  const box = new THREE.Box3(),
    one = new THREE.Box3(),
    mid = new THREE.Vector3(),
    look = new THREE.Vector3(),
    span = new THREE.Vector3();
  let apart = 0,
    near = 0,
    side = -0.6,
    idle = 0,
    worn;
  return {
    scene,
    camera,
    targets: [bot.root],
    pick: ({ object }) => pieces.find((p) => p.m === object)?.key ?? null,
    dispose: () => wear(null),
    pose(s) {
      const { part, apart: goal } = live.current,
        soft = s.calm ? 1 : ease(s.dt, 4);
      apart = lerp(apart, goal, soft);
      near = lerp(near, part ? 1 : 0, soft);
      if (!s.held && !part) idle += s.dt * 0.18;
      side = -0.6 + idle + s.turn * 4.5;
      stand(bot, turner, { y: -0.75 - apart * 0.55, turn: 0, apart, eyes: 0.5 + apart });
      turner.rotation.set(0.12 + s.tilt * 1.6, side, 0, 'XYZ');
      if (worn !== part) wear((worn = part));
      turner.updateMatrixWorld(true);
      mid.set(0, 0.1, 0);
      if (part) {
        // Both sides' wheels and motors: look at the nearer side.
        box.makeEmpty();
        for (const p of pieces) if (p.key === part) box.union(one.setFromObject(p.m));
        box.getCenter(mid);
        box.getSize(span);
      }
      look.lerp(mid, s.calm ? 1 : ease(s.dt, 5));
      const wide = Math.max(1, 1.12 / s.aspect),
        whole = (8.6 + apart * 2.6) * wide,
        close = part ? Math.max(4.6, Math.max(span.x, span.y, span.z) * 2.5) * wide : whole;
      const far = lerp(camera.userData.far ?? whole, close, soft);
      camera.userData.far = far;
      camera.position.set(look.x * near * 0.9, look.y * near + 1.1, far);
      camera.lookAt(look.x * near, look.y * near + (1 - near) * 0.05, look.z * near * 0.4);
    },
  };
}

// ---------- between rooms: walk through a vaulted doorway ----------
const DOOR = { half: 2.5, spring: 3.1 };
function archway(flat) {
  const { half, spring } = DOOR;
  const wall = new THREE.Shape([new THREE.Vector2(-26, 0), new THREE.Vector2(26, 0), new THREE.Vector2(26, 12), new THREE.Vector2(-26, 12)]);
  const hole = new THREE.Path();
  hole.moveTo(-half, 0);
  hole.lineTo(-half, spring);
  hole.absarc(0, spring, half, Math.PI, 0, true);
  hole.lineTo(half, 0);
  hole.closePath();
  wall.holes.push(hole);
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a231b, roughness: 0.85 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.9, bevelEnabled: false, curveSegments: flat ? 20 : 36 }), stone));
  // A strip of light follows the opening, its glow washing over the stone.
  const outline = (r, n = 48) => {
    const pts = [[-r, 0]];
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (1 - i / n);
      pts.push([Math.cos(a) * r, spring + Math.sin(a) * r]);
    }
    pts.push([r, 0]);
    return pts;
  };
  const ribbon = (from, to, z, material) => {
    const inner = outline(from),
      outer = outline(to),
      at = [],
      uv = [],
      index = [];
    inner.forEach((p, i) => {
      at.push(...p, z, ...outer[i], z);
      uv.push(0, 0.5, 1, 0.5);
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    g.add(new THREE.Mesh(geo, material));
    return material;
  };
  const wash = (k, texture) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffb866).multiplyScalar(k),
      map: texture ?? null,
      side: THREE.DoubleSide,
      transparent: Boolean(texture),
      depthWrite: !texture,
      blending: texture ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: !texture,
    });
  const strips = [
    ribbon(half + 0.13, half + 0.18, 0.93, wash(2.1)),
    ribbon(half + 0.18, half + 1.5, 0.92, wash(0.5, fadeOut())),
    ribbon(half + 0.13, half - 0.55, 0.94, wash(0.28, fadeOut())),
  ];
  strips.forEach((m) => (m.userData.full = m.color.clone()));
  g.userData.light = (k) => strips.forEach((m) => m.color.copy(m.userData.full).multiplyScalar(k));
  return g;
}

export async function doorway(kit, { numeral, kind, prints = [] }) {
  const { scene, camera } = set(46);
  scene.fog = new THREE.Fog(0x0a0806, 14, 40);
  const world = new THREE.Group();
  const gaps = [0, -7.5, -15],
    arches = gaps.map((z) => {
      const a = archway(kit.lite);
      a.position.z = z;
      const l = new THREE.PointLight(0xffc27a, 22, 11, 1.7);
      l.position.set(0, 4.4, z + 2.6);
      a.userData.lamp = l;
      world.add(a, l);
      return a;
    });
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: words(numeral, { size: 150 }), transparent: true, depthWrite: false }),
  );
  plate.position.set(0, 4.15, 0.6);
  world.add(plate);

  // What waits in the next room.
  let bot;
  const end = new THREE.Group();
  end.position.z = -22;
  const spot = new THREE.SpotLight(0xfff0dc, 320, 30, 0.42, 0.6, 1.4);
  spot.position.set(1.5, 9, -17);
  spot.target = end;
  world.add(spot);
  if (kind === 'robot') {
    bot = await kit.robot();
    end.add(plinth(2, 0.5));
  } else if (kind === 'gears') {
    const metal = new THREE.MeshStandardMaterial({ color: 0xd0a45c, roughness: 0.34, metalness: 0.75, emissive: 0x2c1b06 });
    for (const [n, x, y, way] of [[20, -0.95, 1.7, 1], [12, 1.05, 2.75, -20 / 12], [10, 0.98, 0.78, -2]]) {
      const cog = new THREE.Mesh(gear(n), metal);
      cog.position.set(x, y, 0);
      cog.userData.way = way;
      end.add(cog);
    }
  } else {
    const shots = await Promise.all(prints.slice(0, 5).map((p) => kit.picture(p, 384).catch(() => null)));
    shots.filter(Boolean).forEach((t, i) => {
      const f = framed(t, i ? 1.35 : 2.1);
      f.position.set([0, -1.55, 1.55, -1.5, 1.5][i], [2.2, 3, 3, 1.35, 1.35][i], [0, 0.7, 0.7, 0.9, 0.9][i]);
      f.rotation.y = [0, 0.4, -0.4, 0.4, -0.4][i];
      end.add(f);
    });
  }
  world.add(end);

  // A polished floor: the same scene, upside down, under dark glass.
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x080706, transparent: true, opacity: 0.84 }));
  glass.rotation.x = -Math.PI / 2;
  glass.position.set(0, 0.002, -12);
  const below = new THREE.Group();
  below.scale.y = -1;
  arches.forEach((a) => {
    const c = a.clone();
    below.add(c);
  });
  if (!bot) below.add(end.clone());
  scene.add(world, below, glass);

  return {
    scene,
    camera,
    pose(s) {
      const k = s.calm ? 0.35 : ss(s.seen, 0.08, 0.95);
      const z = lerp(12.5, -11.5, k);
      camera.position.set(s.px * 0.55 + Math.sin(k * 5) * 0.16, 2.15 + s.py * 0.25, z);
      camera.lookAt(s.px * 0.2, lerp(2.9, 2.0, k), z - 12);
      // Keep the whole opening in view on tall screens.
      camera.fov = clamp(46 * Math.max(1, 0.95 / s.aspect), 46, 74);
      arches.forEach((a, i) => {
        const on = s.calm ? 1 : ss(z, gaps[i] + 15 + i, gaps[i] + 10.5 + i);
        a.userData.light(0.08 + on * 0.92);
        a.userData.lamp.intensity = 22 * on;
      });
      plate.material.opacity = 0.9 * ss(z, 1.5, 5);
      if (bot) stand(bot, end, { y: 0.5, turn: -0.5 + s.t * 0.25, eyes: 1 });
      else end.children.forEach((g) => g.userData.way && (g.rotation.z = g.userData.way * (s.t * 0.12 + s.seen * 2.5)));
    },
  };
}

// ---------- the collection: every exhibit on its own stand ----------
// data.items: [{ id, title, kind, src }]; live.current: { at, onAt(index) }
export async function showroom(kit, { items, rtl }, live) {
  const { scene, camera, lamp } = set(32);
  const GAP = 3.7,
    way = rtl ? -1 : 1;
  scene.fog = new THREE.Fog(0x0c0a08, 10, 19);
  const needs = (kind) => items.some((i) => i.kind === kind);
  const [bot, box] = await Promise.all([needs('robot') ? kit.robot() : null, needs('vaccine') ? kit.vaccine() : null]);
  const make = { kiosk, laptop, monitor, photo: onEasel };
  const stands = items.map((item, i) => {
    const g = new THREE.Group(),
      top = new THREE.Group();
    const post = pillar();
    top.position.y = 1.08;
    g.add(post, top, pool(4, 0xffc070, 0.12));
    g.userData.pick = i;
    // An unseen, easy-to-hit body around the exhibit.
    const reach = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.4, 1.8), new THREE.MeshBasicMaterial({ visible: false }));
    reach.position.y = 1.7;
    g.add(reach);
    scene.add(g);
    return { item, g, top, asked: false };
  });
  const fill = (st) => {
    if (st.asked || !make[st.item.kind]) return;
    st.asked = true;
    kit.picture(st.item.src).then((t) => {
      const o = make[st.item.kind](t);
      o.scale.setScalar(0.01);
      o.userData.grow = true;
      st.top.add(o);
    }, () => {});
  };
  const key = lamp(0xfff0dc, 170, 0.8, 8.5, 4.5, 0.32),
    shaft = beam(0.35, 1.6, 6.5, 0.32);
  shaft.position.set(0, 4.2, 0);
  scene.add(shaft);
  key.target.position.set(0, 1.4, 0);
  const wash = new THREE.HemisphereLight(0xffe2b8, 0x3a2a18, 1.5);
  scene.add(wash);

  let at = live.current.at,
    turned = 0;
  return {
    scene,
    camera,
    targets: stands.map((st) => st.g),
    pose(s) {
      const last = items.length - 1;
      if (s.turn !== turned) {
        at = clamp(at - (s.turn - turned) * 3.2 * way * Math.max(0.45, Math.min(1, s.aspect / 2)), -0.4, last + 0.4);
        turned = s.turn;
        const near = clamp(Math.round(at), 0, last);
        if (near !== live.current.at) live.current.onAt(near);
      }
      if (!s.held) at = lerp(at, live.current.at, s.calm ? 1 : ease(s.dt, 4.5));
      stands.forEach((st, i) => {
        const off = i - at,
          far = Math.abs(off);
        // Placed even when too far to be drawn: clicks look for hidden stands too.
        st.g.position.set(off * GAP * way, 0, -Math.min(6, far ** 1.5 * 0.95));
        st.g.visible = far < 4.5;
        if (!st.g.visible) return;
        if (far < 3.2) fill(st);
        st.g.rotation.y = clamp(-off * way * 0.22, -0.7, 0.7);
        const focus = 1 - ss(far, 0, 0.9);
        const sway = st.item.kind === 'robot' || st.item.kind === 'vaccine' ? s.t * 0.4 * focus - 0.5 : Math.sin(s.t * 0.5) * 0.28 * focus;
        st.top.rotation.y = sway + s.px * 0.25 * focus;
        for (const o of st.top.children)
          if (o.userData.grow) o.scale.setScalar(Math.min(1.25, o.scale.x + (s.calm ? 2 : s.dt * 2.4)));
        if (st.item.kind === 'robot') stand(bot, st.top, { scale: 0.74, eyes: 0.4 + focus });
        if (st.item.kind === 'vaccine' && box.parent !== st.top) {
          st.top.add(box);
          box.position.set(0, 0, 0);
          box.rotation.set(0, 0, 0);
          box.scale.setScalar(0.74);
        }
      });
      const wide = Math.max(1, 1.25 / s.aspect);
      camera.position.set(s.px * 0.5, 2.55 + s.py * 0.25, 7.3 * wide);
      camera.lookAt(0, 1.55, 0);
    },
  };
}

// ---------- the toolkit: one object per skill ----------
// live.current: { hot: label | null }
export async function toolkit(kit, { labels }, live) {
  const { scene, camera, lamp } = set(24);
  lamp(0xfff0dc, 420, 4, 9, 12, 0.7);
  lamp(0x9db8ff, 160, -10, 3, 5, 0.8);
  scene.add(new THREE.HemisphereLight(0xffe9cf, 0x1a120a, 0.9));
  const tools = labels
    .map((label) => ({ label, o: toolFor(label) }))
    .filter((x) => x.o)
    .map(({ label, o }, i) => {
      const g = new THREE.Group();
      g.add(o);
      g.userData.pick = label;
      const reach = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      g.add(reach);
      scene.add(g);
      return { label, g, o, seed: i * 1.7, k: 0 };
    });
  return {
    scene,
    camera,
    targets: tools.map((x) => x.g),
    pose(s) {
      const cols = s.aspect > 1.9 ? 7 : s.aspect > 1.2 ? 5 : 4,
        rows = Math.ceil(tools.length / cols);
      const X = 2.25,
        Y = 2.15;
      tools.forEach((x, i) => {
        const r = Math.floor(i / cols),
          inRow = Math.min(cols, tools.length - r * cols),
          c = (i % cols) - (inRow - 1) / 2;
        const hot = live.current.hot === x.label ? 1 : 0;
        x.k = lerp(x.k, hot, s.calm ? 1 : ease(s.dt, 7));
        // They rise into place one after another as the section arrives.
        const inn = s.calm ? 1 : ss(s.seen, 0.12 + i * 0.012, 0.32 + i * 0.012);
        x.g.position.set(c * X, ((rows - 1) / 2 - r) * Y + Math.sin(s.t * 0.8 + x.seed) * 0.09 - (1 - inn) * 2.2, -Math.abs(c) * 0.22 + x.k * 1.1);
        x.g.scale.setScalar((1.2 + x.k * 0.3) * (0.3 + inn * 0.7));
        x.g.rotation.set(-s.py * 0.25, Math.sin(s.t * 0.35 + x.seed) * 0.5 + s.px * 0.45 + s.turn * 5 + x.k * s.t * 0.9 + (1 - inn) * 3, 0);
        x.o.userData.tick?.(s.t + x.seed);
      });
      const half = Math.tan(THREE.MathUtils.degToRad(12));
      camera.position.set(0, 0, Math.max((rows * Y * 0.55) / half, (cols * X * 0.5) / (half * s.aspect)) + 0.6);
      camera.lookAt(0, 0, 0);
    },
  };
}

// ---------- the timeline: the robot drives down the line ----------
// live.current: { y } — how far down the page it has come, in pixels
export async function road(kit, _, live) {
  const { scene, camera, lamp } = set(30);
  const bot = await kit.robot();
  lamp(0xfff0dc, 130, 2, 8, 3, 0.5);
  lamp(0x9db8ff, 50, -6, 4, -4);
  const glow = pool(5, 0xffc070, 0.3),
    ahead = pool(3.4, 0xff5a3a, 0.35);
  ahead.position.z = 2.2;
  scene.add(glow, ahead);
  let y = live.current.y,
    lean = 0;
  return {
    scene,
    camera,
    pose(s) {
      const was = y;
      y = live.current.y;
      lean = lerp(lean, clamp((y - was) / 14, -1, 1), ease(s.dt, 6));
      stand(bot, scene, { turn: Math.sin(y / 170) * 0.22, roll: y / 26, eyes: 0.6 + Math.abs(lean) * 2 });
      bot.root.rotation.x = lean * 0.05;
      ahead.material.opacity = 0.12 + Math.abs(lean) * 0.4;
      camera.position.set(0, 6.3, 5.5);
      camera.lookAt(0, 0.35, 0.15);
    },
  };
}

// ---------- volunteering: a turning ring of photographs ----------
export async function ring(kit, { photos }) {
  const { scene, camera } = set(32);
  const shots = (await Promise.all(photos.slice(0, kit.lite ? 10 : 16).map(async (p, i) => {
    try {
      return { i, t: await kit.picture(p, kit.lite ? 320 : 512) };
    } catch {
      return null;
    }
  }))).filter(Boolean);
  if (!shots.length) throw new Error('no photos');
  scene.fog = new THREE.Fog(0x0b0a08, 7, 17);
  scene.add(new THREE.HemisphereLight(0xffe9cf, 0x1a120a, 1.4));
  const R = Math.max(3.1, shots.length * 0.36),
    wheel = new THREE.Group();
  const frames = shots.map(({ i, t }, n) => {
    const f = framed(t, 1.9),
      a = (n / shots.length) * Math.PI * 2;
    f.position.set(Math.sin(a) * R, n % 2 ? 0.5 : -0.5, Math.cos(a) * R);
    f.rotation.y = a;
    f.userData.pick = i;
    wheel.add(f);
    return f;
  });
  scene.add(wheel);
  const floor = pool(R * 2.6, 0xffc070, 0.16);
  floor.position.y = -1.9;
  scene.add(floor);
  const dust = dustIn(scene, kit.lite ? 30 : 90, R * 2.6, 4, R * 2.6);
  dust.position.y = -2;
  return {
    scene,
    camera,
    targets: frames,
    pose(s) {
      wheel.rotation.y = s.t * 0.09 + (s.calm ? 0 : s.seen * 1.4) + s.turn * 3.2;
      camera.position.set(s.px * 0.8, 0.8 + s.py * 0.5 + (0.5 - s.seen) * 1.4, R + 6.6 * Math.max(1, 1.15 / s.aspect));
      camera.lookAt(0, 0, 0);
    },
  };
}

// ---------- contact: the initials, cast in gold ----------
function letter(strokes) {
  return strokes.map((points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
}
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// A stem with a flared foot and head.
const stem = (x, w) => {
  const f = 0.13,
    k = 0.07;
  return [[x - f, 0], [x + w + f, 0], [x + w + f, k], [x + w, k + 0.09], [x + w, 1.93 - k - 0.02], [x + w + f, 2 - k], [x + w + f, 2], [x - f, 2], [x - f, 2 - k], [x, 1.93 - k - 0.02], [x, k + 0.09], [x - f, k]];
};
const H = letter([stem(0, 0.3), stem(1.12, 0.3), rect(0.28, 0.95, 0.86, 0.11)]);
const N = letter([stem(0.04, 0.12), stem(1.32, 0.12), [[0.02, 2], [0.32, 2], [1.44, 0], [1.24, 0]]]);

export async function monogram(kit) {
  const { scene, camera, lamp } = set(28);
  lamp(0xfff0dc, 160, 4, 6, 8, 0.6);
  lamp(0xffe2b4, 120, -5, 1, 9, 0.6);
  lamp(0x9db8ff, 90, -7, 2, -3, 0.7);
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0b768, roughness: 0.3, metalness: 0.82, emissive: 0x4a2f0c });
  const cast = (shapes, x) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shapes, { depth: 0.36, bevelSize: 0.028, bevelThickness: 0.035, bevelSegments: 3 }), gold);
    m.position.set(-0.72, -1, -0.18);
    g.add(m);
    g.position.x = x;
    return g;
  };
  const h = cast(H, -0.98),
    n = cast(N, 0.98),
    both = new THREE.Group().add(h, n);
  scene.add(both);
  const rings = [2.35, 2.75].map((r, i) => {
    const o = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 140), new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(i ? 0.5 : 0.9) }));
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd08a).multiplyScalar(1.7) }));
    bead.position.x = r;
    o.add(bead);
    scene.add(o);
    return o;
  });
  const dust = dustIn(scene, kit.lite ? 30 : 80, 6, 5, 4);
  dust.position.y = -2.5;
  return {
    scene,
    camera,
    exposure: 1.2,
    pose(s) {
      const inn = s.calm ? 1 : ss(s.seen, 0.1, 0.46);
      both.rotation.y = Math.sin(s.t * 0.45) * 0.55 + s.turn * 6 + s.px * 0.3;
      both.rotation.x = -s.py * 0.2;
      h.position.set(-0.98 - (1 - inn) * 2.6, 0, (1 - inn) * 2);
      n.position.set(0.98 + (1 - inn) * 2.6, 0, (1 - inn) * -2);
      h.rotation.y = (inn - 1) * 3.4;
      n.rotation.y = (1 - inn) * 3.4;
      rings[0].rotation.set(1.25, 0.25, s.t * 0.5);
      rings[1].rotation.set(1.05, -0.45, -s.t * 0.32);
      camera.position.set(0, 0.35, 11.2 * Math.max(1, 1.05 / s.aspect));
      camera.lookAt(0, 0, 0);
    },
  };
}

export { tower } from './tower';
export { picture, swirl } from './pictures';
