// The museum: a barrel-vaulted hall with a sumo ring at its centre (z = 0),
// framed exhibits between the ribs, a screening room beyond the far door and the
// archive behind it. Everything hung in it comes from the museum's own data.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { ARCHIVE, RING, SCREENS, VACCINE } from './cut';
import { hallLight } from './light';

const ROWS = [22, 13, 4, -5, -14, -23, -32, -41, -50]; // z of each rib
const HALF = 11,
  SPRING = 7.5; // hall half-width, height where the vault starts
const GOLD = 0xc9a96e;
const WALL = [
  [1, -9.5],
  [-1, -9.5],
  [1, -18.5],
  [-1, -18.5],
  [1, -27.5],
  [-1, -27.5],
  [1, -36.5],
  [-1, -36.5],
]; // [side, z] of each framed picture

const reflectShader = {
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 0.5 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix * vec4(position,1.); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec4 vUv; varying vec3 vW;
    void main(){
      vec2 uv = vUv.xy / vUv.w; vec3 v = cameraPosition - vW; float d = length(v); vec3 c = vec3(0.); float n = 0.;
      for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) { float w = 1. / (1. + float(i*i) * .35 + float(j*j)); c += min(texture2D(tDiffuse, uv + vec2(float(j) * .0016, float(i) * .0034)).rgb, vec3(4.)) * w; n += w; }
      // Polished stone reflects little straight down and almost everything at a glance.
      float fres = .05 + .95 * pow(1. - clamp(v.y / d, 0., 1.), 4.);
      vec2 g = abs(fract(vW.xz / 2.75) - .5); float seam = smoothstep(.5, .494, max(g.x, g.y));
      gl_FragColor = vec4(c / n * fres * strength * mix(.35, 1., seam), 1.);
    }`,
};

export const glowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.4, 'rgba(255,255,255,.38)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const glow = (w, h, color) =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

// Lettering drawn once onto a transparent card.
function lettering(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// Sets text at `size`, or as much smaller as it takes to fit the width.
function fitText(g, text, font, size, x, y, max) {
  g.font = font.replace('$', size);
  const w = g.measureText(text).width;
  if (w > max) g.font = font.replace('$', Math.floor((size * max) / w));
  g.fillText(text, x, y);
}
const SERIF = '500 $px "Cormorant Garamond", Amiri, Georgia, serif';

export function buildHall(scene, picture, lite, box, { frames, screens: films, prints }) {
  const lit = []; // { z, set(k) } things that come on with their row
  const { u: glowing, light } = hallLight({ rows: ROWS, half: HALF, spring: SPRING, archive: ARCHIVE });
  const stone = light(new THREE.MeshStandardMaterial({ color: 0x75644f, roughness: 0.86 }), 1);
  const dark = light(new THREE.MeshStandardMaterial({ color: 0x4a3d30, roughness: 0.92, side: THREE.DoubleSide }), 0);
  const ceiling = light(new THREE.MeshStandardMaterial({ color: 0x5d4e3d, roughness: 0.92, side: THREE.DoubleSide }), 2);
  const add = (geo, mat, x, y, z) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    scene.add(o);
    return o;
  };

  const floor = add(
    new THREE.PlaneGeometry(60, 230),
    light(new THREE.MeshStandardMaterial({ color: 0x16120f, roughness: 0.42 }), 3),
    0,
    0,
    -65,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const px = lite ? 384 : 900;
  const mirror = new Reflector(new THREE.PlaneGeometry(60, 230), {
    textureWidth: px,
    textureHeight: px,
    clipBias: 0.003,
    multisample: lite ? 0 : 4,
    shader: reflectShader,
  });
  Object.assign(mirror.material, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, 0.012, -65);
  scene.add(mirror);

  // Vault, side walls and end walls.
  const vault = add(new THREE.CylinderGeometry(HALF + 0.9, HALF + 0.9, 88, 48, 1, true, 0, Math.PI), ceiling, 0, SPRING, -11.5);
  vault.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)),
  );
  for (const s of [-1, 1]) {
    const w = add(new THREE.PlaneGeometry(88, SPRING + 0.2), stone, s * (HALF + 0.9), SPRING / 2, -11.5);
    w.rotation.y = (-s * Math.PI) / 2;
    add(new THREE.BoxGeometry(0.35, 0.5, 88), dark, s * (HALF + 0.75), 0.25, -11.5);
    add(new THREE.BoxGeometry(0.6, 0.3, 88), stone, s * (HALF + 0.65), SPRING, -11.5);
  }
  const end = new THREE.Shape();
  end.absarc(0, SPRING, HALF + 1, 0, Math.PI);
  end.lineTo(-HALF - 1, 0);
  end.lineTo(HALF + 1, 0);
  const door = new THREE.Path();
  door.moveTo(-6, 0);
  door.lineTo(-6, 6);
  door.absarc(0, 6, 6, Math.PI, 0, true);
  door.lineTo(6, 0);
  door.closePath();
  end.holes.push(door);
  add(new THREE.ExtrudeGeometry(end, { depth: 1.2, bevelEnabled: false, curveSegments: 40 }), stone, 0, 0, -55);

  // Ribs: two piers and an arch each, with a thin line of light on the inside edge.
  const pier = new THREE.BoxGeometry(1.1, SPRING, 1.3),
    arch = new THREE.TorusGeometry(HALF + 0.35, 0.5, 8, 60, Math.PI);
  const strip = new THREE.TorusGeometry(HALF - 0.2, 0.035, 6, 80, Math.PI),
    leg = new THREE.BoxGeometry(0.07, SPRING, 0.07);
  ROWS.forEach((z, i) => {
    const m = new THREE.MeshBasicMaterial({ color: 0 });
    for (const s of [-1, 1]) {
      add(pier, stone, s * (HALF + 0.35), SPRING / 2, z);
      add(leg, m, s * (HALF - 0.2), SPRING / 2, z);
    }
    add(arch, stone, 0, SPRING, z).scale.z = 1.3;
    add(strip, m, 0, SPRING, z);
    lit.push({
      z,
      set(k) {
        m.color.setRGB(3.4 * k, 2.35 * k, 1.25 * k);
        glowing.ribOn.value[i] = 1.5 * k;
      },
    });
  });

  // Framed photos, each with its own picture light.
  const gold = new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 0.9,
    roughness: 0.35,
    emissive: GOLD,
    emissiveIntensity: 0.02,
  });
  const matte = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.9 });
  // Hangs a framed picture, no bigger than maxW by maxH, with its name on a plate below.
  const hang = ({ src, title }, maxW, maxH) => {
    const g = new THREE.Group(),
      pic = new THREE.MeshBasicMaterial({ color: 0 }),
      wash = glow(maxW * 1.6, maxH * 2.1, 0xffd19a);
    wash.position.set(0, 0.4, 0.02);
    g.add(wash);
    const plate = new THREE.MeshBasicMaterial({
      color: 0,
      transparent: true,
      map: lettering(512, 80, (c) => {
        c.fillStyle = '#e9d3a4';
        fitText(c, title, SERIF, 46, 256, 42, 500);
      }),
    });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(maxW * 0.62, (maxW * 0.62 * 80) / 512), plate);
    label.position.set(0, -maxH / 2 - 0.62, 0.1);
    g.add(label);
    picture(src, (t) => {
      const a = t.image.width / t.image.height,
        h = Math.min(maxH, maxW / a),
        w = h * a;
      pic.map = t;
      pic.needsUpdate = true;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, h + 0.4, 0.16), gold);
      fr.position.z = 0.09;
      const mat = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.02), matte);
      mat.position.z = 0.18;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pic);
      p.position.z = 0.2;
      g.add(fr, mat, p);
      label.position.y = -h / 2 - 0.55;
    });
    scene.add(g);
    return {
      g,
      set(k) {
        pic.color.setScalar(0.78 * k);
        plate.color.setScalar(k);
        wash.material.opacity = 0.14 * k;
      },
    };
  };
  frames.slice(0, WALL.length).forEach((frame, i) => {
    const [s, z] = WALL[i],
      { g, set } = hang(frame, 5.4, 4.2);
    g.position.set(s * (HALF + 0.8), 3.9, z);
    g.rotation.y = (-s * Math.PI) / 2;
    lit.push({ z, set });
  });

  // Sumo ring: black disc, white edge, two start lines, a gold line of light at its foot.
  const ring = new THREE.Group();
  scene.add(ring);
  const cyl = (r, h, m, y) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 96), m);
    o.position.y = y;
    o.receiveShadow = true;
    ring.add(o);
    return o;
  };
  // Its painted top is worn matte, so lamps leave a soft sheen and no glare.
  cyl(RING.r, RING.h, light(new THREE.MeshStandardMaterial({ color: 0x1b1a1c, roughness: 0.78 }), 0), RING.h / 2);
  const flat = (geo, m, y) => {
    const o = new THREE.Mesh(geo, m);
    o.rotation.x = -Math.PI / 2;
    o.position.y = y;
    o.receiveShadow = true;
    ring.add(o);
    return o;
  };
  flat(
    new THREE.RingGeometry(RING.r - 0.42, RING.r - 0.04, 96),
    light(new THREE.MeshStandardMaterial({ color: 0xb5b0a6, roughness: 0.7 }), 0),
    RING.h + 0.004,
  );
  for (const x of [-1.5, 1.5])
    flat(
      new THREE.PlaneGeometry(0.16, 1.9),
      new THREE.MeshStandardMaterial({ color: 0x5a2b1c, roughness: 0.7 }),
      RING.h + 0.004,
    ).position.x = x;
  const foot = new THREE.MeshBasicMaterial({ color: 0 }),
    line = new THREE.Mesh(new THREE.TorusGeometry(RING.r + 0.06, 0.03, 6, 120), foot);
  line.rotation.x = Math.PI / 2;
  line.position.y = 0.06;
  ring.add(line);

  // Screening room: the web projects on giant glowing screens.
  const bezel = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.35 });
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(25, 15), stone, s * 17, 7.5, -67.5).rotation.y = (-s * Math.PI) / 2;
  const sizes = films.map(() => ({ w: 6.4, h: 4 }));
  const screens = films.map(({ src }, i) => {
    const { x, y, z, turn } = SCREENS[i],
      m = new THREE.MeshBasicMaterial({ color: 0 }),
      halo = glow(13.4, 10.2, 0x8fa9d8),
      shine = new THREE.Vector3(0.5, 0.6, 0.8);
    glowing.tvAt.value[i].set(x, y, z);
    glowing.tvFace.value[i].set(Math.sin(turn), 0, Math.cos(turn));
    picture(src, (t) => {
      const a = t.image.width / t.image.height,
        w = Math.min(6.4, 4.2 * a),
        h = w / a;
      sizes[i] = { w, h };
      m.map = t;
      m.needsUpdate = true;
      add(new THREE.PlaneGeometry(w, h), m, x, y, z).rotation.y = turn;
      const back = add(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.16), bezel, x, y, z);
      back.rotation.y = turn;
      back.translateZ(-0.1);
      // The screen throws its own colours on the room.
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const g = c.getContext('2d');
      g.drawImage(t.image, 0, 0, 1, 1);
      const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
      shine.set(r, gr, b).divideScalar(255).multiply(shine.clone().set(r, gr, b).divideScalar(255)).addScalar(0.02);
      halo.scale.set(w / 6.4, h / 4, 1);
    });
    halo.position.set(x, y, z - 0.3);
    halo.rotation.y = turn;
    scene.add(halo);
    return (k) => {
      m.color.setScalar(0.95 * k);
      halo.material.opacity = 0.1 * k;
      glowing.tvColor.value[i].copy(shine).multiplyScalar(2.4 * k);
    };
  });

  // The archive: a corridor behind the screens, reached through a lit arch.
  const { from, to, half } = ARCHIVE,
    long = from - to,
    mid = (from + to) / 2,
    night = new THREE.MeshBasicMaterial({ color: 0x030303 });
  {
    const wall = new THREE.Shape();
    wall.moveTo(-30, 0);
    wall.lineTo(30, 0);
    wall.lineTo(30, 30);
    wall.lineTo(-30, 30);
    const arch = new THREE.Path();
    arch.moveTo(-2.6, 0);
    arch.lineTo(-2.6, 2.4);
    arch.absarc(0, 2.4, 2.6, Math.PI, 0, true);
    arch.lineTo(2.6, 0);
    wall.holes.push(arch);
    add(new THREE.ShapeGeometry(wall, 40), night, 0, 0, from);
  }
  const thread = new THREE.MeshBasicMaterial({ color: 0 });
  add(new THREE.TorusGeometry(2.66, 0.03, 6, 60, Math.PI), thread, 0, 2.4, from + 0.05);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 2.4, 0.06), thread, s * 2.66, 1.2, from + 0.05);
  for (const s of [-1, 1]) {
    add(new THREE.PlaneGeometry(long, 5.4), stone, s * half, 2.7, mid).rotation.y = (-s * Math.PI) / 2;
    add(new THREE.BoxGeometry(0.05, 0.05, long - 0.8), thread, s * (half - 0.1), 0.12, mid);
    add(new THREE.BoxGeometry(0.05, 0.05, long - 0.8), thread, s * (half - 0.1), 5.1, mid);
  }
  add(new THREE.PlaneGeometry(half * 2, long), dark, 0, 5.4, mid).rotation.x = Math.PI / 2;
  const dawn = new THREE.MeshBasicMaterial({ color: 0 });
  add(new THREE.PlaneGeometry(half * 2, 5.4), dawn, 0, 2.7, to);
  const corridor = prints.map((print, i) => {
    const s = i % 2 ? 1 : -1,
      { g, set } = hang(print, 3, 2.3),
      z = from - 5 - (i * (long - 10)) / Math.max(1, prints.length);
    g.position.set(s * (half - 1.15), 2.6, z);
    g.rotation.y = -s * 0.85;
    return { z, set };
  });
  // The real vaccine box, door open, on a plinth under glass.
  const show = new THREE.Group();
  show.position.set(VACCINE.x, 0, VACCINE.z);
  scene.add(show);
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 1.5, 3.6),
    light(new THREE.MeshStandardMaterial({ color: 0x3a322a, roughness: 0.6 }), 0),
  );
  plinth.position.y = 0.75;
  plinth.castShadow = plinth.receiveShadow = true;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 2.7, 3.4),
    // Clean glass shows only what it reflects, so that is all it adds.
    new THREE.MeshStandardMaterial({
      color: 0,
      transparent: true,
      blending: THREE.AdditiveBlending,
      roughness: 0.03,
      depthWrite: false,
    }),
  );
  glass.position.y = 2.85;
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(glass.geometry),
    new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0 }),
  );
  edges.position.copy(glass.position);
  const cool = new THREE.PointLight(0xbfe4ff, 0, 5, 1.6),
    lamp = new THREE.SpotLight(0xffecd2, 0, 14, 0.42, 0.6, 1.3);
  lamp.position.set(-1.6, 9.5, 2.6);
  lamp.target.position.set(0, 2, 0);
  if (!lite) {
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.radius = 3;
    lamp.shadow.normalBias = 0.03;
    lamp.shadow.bias = -0.0005;
    lamp.shadow.camera.near = 3;
    lamp.shadow.autoUpdate = false;
    lamp.shadow.needsUpdate = true;
  }
  const turn = new THREE.Group();
  turn.position.y = 1.52;
  show.add(plinth, glass, edges, turn, lamp, lamp.target);
  if (box) {
    const b = new THREE.Box3();
    box.forEach((m) => {
      turn.add(m);
      b.expandByObject(m);
    });
    const c = b.getCenter(new THREE.Vector3()),
      s = 2.75 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    box.forEach((m) => m.position.set(-c.x, -b.min.y, -c.z));
    turn.scale.setScalar(s);
    cool.position.set(-0.5, (b.max.y - b.min.y) * 0.55, 0.35);
    turn.add(cool);
  }

  // Every lamp that lights the hall is a thing hanging in it.
  const casing = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.6, roughness: 0.5 });
  const fixture = (from, to, hung = true) => {
    const g = new THREE.Group(),
      lens = new THREE.MeshBasicMaterial({ color: 0 }),
      can = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.8, 32, 1, true), casing),
      back = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), casing),
      glass = new THREE.Mesh(new THREE.CircleGeometry(0.24, 32), lens);
    casing.side = THREE.DoubleSide;
    can.rotation.x = Math.PI / 2;
    back.rotation.x = -Math.PI / 2;
    back.position.z = -0.4;
    glass.position.z = 0.28;
    g.add(can, back, glass);
    g.position.copy(from);
    g.lookAt(to);
    g.translateZ(-0.45); // the light starts at the glass
    scene.add(g);
    const top = hung ? SPRING + Math.sqrt((HALF + 0.9) ** 2 - from.x ** 2) - from.y : 0;
    if (hung) add(new THREE.CylinderGeometry(0.035, 0.035, top, 8), casing, g.position.x, from.y + top / 2 + 0.2, g.position.z);
    else add(new THREE.BoxGeometry(HALF - Math.abs(from.x) + 0.2, 0.08, 0.08), casing, (from.x + Math.sign(from.x) * HALF) / 2, from.y, g.position.z);
    return lens.color;
  };
  const vaccineLens = { color: fixture(new THREE.Vector3(VACCINE.x - 1.6, 9.5, VACCINE.z + 2.6), new THREE.Vector3(VACCINE.x, 2, VACCINE.z)) };

  const { smoothstep } = THREE.MathUtils;
  return {
    mirror,
    fixture,
    foot,
    sizes,
    vaccine(k, spin) {
      lamp.intensity = 95 * k;
      // Drawn at least once: surfaces can't read a shadow that was never made.
      lamp.shadow.needsUpdate = k > 0 || !lamp.shadow.map;
      if (vaccineLens) vaccineLens.color.setRGB(9 * k, 7.6 * k, 5.6 * k);
      cool.intensity = 2.2 * k;
      edges.material.opacity = 0.55 * k;
      turn.rotation.y = spin;
    },
    // front: rows light up one after another, from the visitor's end of the hall inwards.
    light(front) {
      for (const r of lit) r.set(smoothstep(front - ((22 - r.z) / 72) * 6, 0, 0.7));
    },
    // on: the screens come on one by one; subject: the one being visited, the rest dim.
    screen(on, subject) {
      screens.forEach((f, i) => f(smoothstep(on * 4 - i * 0.7, 0, 1) * (subject < 0 || i === subject ? 1 : 0.07)));
    },
    // The archive lights up around the camera; end: the daylight at its far side.
    archive(on, z, end) {
      thread.color.setRGB(2.6 * on, 1.8 * on, 0.95 * on);
      glowing.threadOn.value = 1.5 * on;
      dawn.color.setRGB(0.1 * on + 5 * end, 0.075 * on + 4.4 * end, 0.04 * on + 3.6 * end);
      for (const c of corridor) c.set(on * (1 - smoothstep(z - c.z, 14, 34)));
    },
  };
}
