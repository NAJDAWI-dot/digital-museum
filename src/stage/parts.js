// Props for the museum's 3D exhibits: stands, screens, frames, and one small
// object per skill in the toolkit. Everything is built from simple shapes, about
// one unit across, standing at the origin.
import * as THREE from 'three';

export const GOLD = 0xc9a96e;
const M = (color, roughness = 0.5, metalness = 0, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const paint = {
  black: M(0x17171a, 0.55),
  graphite: M(0x2a2c31, 0.42, 0.4),
  steel: M(0xb9bec6, 0.32, 1),
  gold: M(0xd9b36a, 0.3, 1),
  gilt: M(0xb98a3e, 0.42, 0.55, { emissive: 0x3a2408 }),
  copper: M(0xc97a45, 0.35, 1),
  white: M(0xe9e6df, 0.5),
  stone: M(0x1b1713, 0.72, 0.1),
  green: M(0x12633a, 0.5, 0.1),
  red: M(0xb3202c, 0.45),
  blue: M(0x2458c5, 0.4),
};
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  return o;
};
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const tube = (r, h, mat, x, y, z, seg = 28) => mesh(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z);
const group = (...parts) => new THREE.Group().add(...parts);
const lay = (o, x = 0, y = 0, z = 0) => (o.rotation.set(x, y, z), o);
const shine = (color, k = 1.5) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

function card(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function words(text, { size = 120, color = '#e6cf9f', w = 256, h = 256, font = '500 $px "Cormorant Garamond", Georgia, serif', back } = {}) {
  return card(w, h, (g) => {
    if (back) {
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = font.replace('$', size);
    g.fillText(text, w / 2, h / 2);
  });
}

// The curator's initials on dark board, for a frame still waiting for its photo.
export const initials = () => {
  const t = card(512, 640, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h / 2, h * 0.7);
    r.addColorStop(0, '#3a2f20');
    r.addColorStop(1, '#12100d');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(201,169,110,.5)';
    g.lineWidth = 2;
    g.strokeRect(34, 34, w - 68, h - 68);
    g.fillStyle = '#e6cf9f';
    g.font = '300 230px "Cormorant Garamond", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('HN', w / 2, h / 2 + 10);
  });
  return t;
};

let soft;
export const softSpot = () =>
  (soft ??= card(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.45, 'rgba(255,255,255,.36)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }));
let fading;
// Bright on one side, nothing on the other.
export const fadeOut = () =>
  (fading ??= card(128, 4, (g) => {
    for (let x = 0; x < 128; x++) {
      const v = Math.round(255 * (1 - x / 127) ** 2.6);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, 0, 1, 4);
    }
  }));
// A pool of light, or of shade, lying on the floor.
export function pool(size, color, opacity, dark = false) {
  const o = mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: softSpot(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    }),
  );
  o.rotation.x = -Math.PI / 2;
  return o;
}
// A visible shaft of light, brightest at the lamp.
export function beam(top, bottom, height, strength = 0.14) {
  const o = mesh(
    new THREE.CylinderGeometry(top, bottom, height, 48, 1, true),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { k: { value: strength } },
      vertexShader:
        'varying vec3 n; varying vec3 e; varying float h; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); h = uv.y; gl_Position = projectionMatrix * v; }',
      fragmentShader:
        'uniform float k; varying vec3 n; varying vec3 e; varying float h; void main(){ float f = pow(abs(dot(n,e)), 2.2) * smoothstep(0., .4, h) * k; gl_FragColor = vec4(vec3(1.,.84,.6) * f, f); }',
    }),
  );
  return o;
}

export function plinth(r, h, seg = 72) {
  const rim = mesh(new THREE.TorusGeometry(r * 1.005, 0.022, 8, seg), shine(0xffd08a, 1.7), 0, h - 0.07, 0);
  rim.rotation.x = Math.PI / 2;
  return group(tube(r, h, paint.stone, 0, h / 2, 0, seg), tube(r * 1.09, 0.1, paint.stone, 0, 0.05, 0, seg), rim);
}
export const pillar = () =>
  group(box(1.5, 1, 1.5, paint.stone, 0, 0.5, 0), box(1.62, 0.07, 1.62, paint.stone, 0, 1.0, 0), box(1.5, 0.02, 1.5, shine(0xffd08a, 1.5), 0, 0.945, 0));

const face = (texture, w, h, lit = 0.9) =>
  mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color(lit, lit, lit) }));
const ratio = (t) => t.image.width / t.image.height;

const cogs = {};
// A clock wheel with `n` teeth; wheels of different sizes mesh.
export function gear(n) {
  if (cogs[n]) return cogs[n];
  const shape = new THREE.Shape(),
    r = n * 0.068;
  for (let i = 0; i < n * 4; i++) {
    const a = ((i + 0.5) / (n * 4)) * Math.PI * 2,
      k = i % 4 < 2 ? r + 0.1 : r - 0.08;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    shape.holes.push(new THREE.Path().absarc(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, r * 0.2, 0, Math.PI * 2));
  }
  return (cogs[n] = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 12 }));
}

// A picture in a deep gilt frame, `size` along its longer side.
export function framed(texture, size = 1.6) {
  const a = ratio(texture),
    w = a > 1 ? size : size * a,
    h = a > 1 ? size / a : size,
    b = size * 0.055;
  const g = group(box(w + b * 2.4, h + b * 2.4, 0.05, paint.black, 0, 0, -0.03));
  for (const s of [-1, 1]) {
    g.add(box(w + b * 2, b, 0.13, paint.gilt, 0, s * (h / 2 + b / 2), 0), box(b, h, 0.13, paint.gilt, s * (w / 2 + b / 2), 0, 0));
  }
  const p = face(texture, w, h, 0.86);
  p.position.z = 0.02;
  g.add(p);
  g.userData.high = h + b * 2;
  return g;
}
export function onEasel(texture) {
  const f = framed(texture, 1.7),
    high = f.userData.high;
  f.position.set(0, high / 2 + 0.16, 0.06);
  f.rotation.x = -0.1;
  const leg = (x, tilt) => lay(tube(0.03, high + 0.5, paint.graphite, x, (high + 0.4) / 2, -0.12), tilt, 0, -x * 0.28);
  return group(f, leg(-0.42, -0.1), leg(0.42, -0.1), leg(0, 0.22), box(1.1, 0.05, 0.12, paint.graphite, 0, 0.13, 0.08));
}
export function monitor(texture) {
  const a = Math.min(1.9, Math.max(0.9, ratio(texture))),
    h = 1.15,
    w = h * a;
  const p = face(texture, w, h);
  p.position.set(0, h / 2 + 0.42, 0.045);
  return group(
    box(w + 0.08, h + 0.08, 0.07, paint.black, 0, h / 2 + 0.42, 0),
    p,
    box(0.12, 0.45, 0.06, paint.steel, 0, 0.24, -0.05),
    box(0.75, 0.035, 0.5, paint.steel, 0, 0.02, 0),
  );
}
export function laptop(texture) {
  const a = Math.min(1.75, Math.max(1.2, ratio(texture))),
    h = 1.05,
    w = h * a;
  const p = face(texture, w, h);
  p.position.set(0, h / 2 + 0.04, 0.026);
  const lid = group(box(w + 0.09, h + 0.1, 0.04, paint.graphite, 0, h / 2 + 0.03, 0), p);
  lid.position.set(0, 0.05, -0.42);
  lid.rotation.x = -0.22;
  const keys = mesh(
    new THREE.PlaneGeometry(w * 0.86, 0.42),
    new THREE.MeshStandardMaterial({
      roughness: 0.7,
      map: card(512, 180, (g) => {
        g.fillStyle = '#1a1b1f';
        g.fillRect(0, 0, 512, 180);
        g.fillStyle = '#34363c';
        for (let y = 0; y < 5; y++) for (let x = 0; x < 14; x++) g.fillRect(6 + x * 36, 6 + y * 35, 31, 29);
      }),
    }),
    0,
    0.057,
    -0.12,
  );
  keys.rotation.x = -Math.PI / 2;
  return group(box(w + 0.09, 0.05, 0.95, paint.graphite, 0, 0.03, 0.04), keys, box(0.42, 0.006, 0.24, paint.black, 0, 0.056, 0.3), lid);
}
// A tool desk's kiosk tablet with a phone beside it.
export function kiosk(texture) {
  const tablet = group(box(1.5, 1.0, 0.06, paint.black), face(texture, 1.38, 0.88));
  tablet.children[1].position.z = 0.032;
  tablet.position.set(-0.18, 0.78, 0);
  tablet.rotation.x = -0.3;
  const phone = group(box(0.4, 0.82, 0.05, paint.graphite), face(texture, 0.36, 0.76, 0.6));
  phone.children[1].position.z = 0.027;
  phone.children[1].material.map = null;
  phone.children[1].material.color.set(0x0d2a1c);
  phone.add(box(0.2, 0.2, 0.01, shine(0x37d67a, 1), 0, 0.12, 0.03), box(0.24, 0.03, 0.01, paint.white, 0, -0.1, 0.03), box(0.16, 0.03, 0.01, paint.steel, 0, -0.17, 0.03));
  phone.position.set(0.86, 0.45, 0.3);
  phone.rotation.set(-0.35, -0.35, 0);
  return group(tablet, lay(box(0.7, 0.75, 0.06, paint.steel, -0.18, 0.36, -0.16), 0.3), phone, box(1.1, 0.04, 0.7, paint.steel, -0.18, 0.02, -0.1));
}

// ---------- the toolkit ----------
function board(w, h, dress) {
  const map = card(512, Math.round((512 * h) / w), (g, W, H) => {
    g.fillStyle = '#0e5132';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2b8a59';
    g.lineWidth = 5;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      let x = rnd() * W,
        y = rnd() * H;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        const d = 40 + rnd() * 110,
          way = Math.floor(rnd() * 8) * (Math.PI / 4);
        g.lineTo((x += Math.cos(way) * d), (y += Math.sin(way) * d));
      }
      g.stroke();
      g.fillStyle = '#d9b36a';
      g.beginPath();
      g.arc(x, y, 9, 0, 7);
      g.fill();
    }
  });
  const g = group(box(w, 0.05, h, paint.green));
  const top = lay(mesh(new THREE.PlaneGeometry(w, h), M(0xffffff, 0.45, 0.15, { map }), 0, 0.027, 0), -Math.PI / 2);
  g.add(top);
  dress?.(g);
  return g;
}
const pins = (g, n, z, w) => {
  for (let i = 0; i < n; i++) g.add(box(0.03, 0.16, 0.03, paint.gold, -w / 2 + (w * (i + 0.5)) / n, 0.08, z));
};
function dip(label, back = '#1d1e22', color = '#e9e6df') {
  const g = group(box(1.1, 0.26, 0.62, paint.black));
  const t = lay(
    mesh(new THREE.PlaneGeometry(1.0, 0.5), M(0xffffff, 0.6, 0, { map: words(label, { w: 512, h: 256, size: 170, color, back, font: '700 $px "DM Mono", monospace' }) }), 0, 0.132, 0),
    -Math.PI / 2,
  );
  g.add(t);
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) g.add(box(0.07, 0.3, 0.03, paint.steel, -0.45 + i * 0.18, -0.12, s * 0.35), box(0.07, 0.03, 0.09, paint.steel, -0.45 + i * 0.18, 0.02, s * 0.32));
  return g;
}
const keycap = (label, mat) => {
  const g = new THREE.CylinderGeometry(0.46, 0.68, 0.55, 4, 1);
  g.rotateY(Math.PI / 4);
  const t = lay(
    mesh(
      new THREE.PlaneGeometry(0.56, 0.56),
      new THREE.MeshBasicMaterial({ map: words(label, { size: 130, color: '#ffffff', font: '700 $px "DM Sans", sans-serif' }), transparent: true }),
      0,
      0.281,
      0,
    ),
    -Math.PI / 2,
  );
  return group(mesh(g, mat), t);
};
const tilted = (o, x = 0.5) => {
  const g = group(o);
  o.rotation.x = x;
  return g;
};
function fanBlades() {
  const f = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const b = box(0.13, 0.015, 0.36, paint.black, 0, 0, 0.24);
    b.rotation.z = 0.5;
    const arm = group(b);
    arm.rotation.y = (i / 7) * Math.PI * 2;
    f.add(arm);
  }
  f.add(tube(0.11, 0.07, paint.graphite));
  return f;
}

// Skill label to object. `tick(t)` moves whatever moves in it.
const TOOLS = {
  'Microcontrollers (ESP32, Arduino)': () =>
    tilted(
      board(1.3, 0.7, (g) => {
        g.add(box(0.5, 0.09, 0.42, paint.steel, -0.3, 0.07, 0), box(0.2, 0.05, 0.42, paint.black, -0.55, 0.05, 0));
        g.add(box(0.24, 0.05, 0.24, paint.black, 0.18, 0.05, 0), box(0.18, 0.09, 0.22, paint.steel, 0.58, 0.07, 0), box(0.05, 0.03, 0.05, shine(0xff3322, 2), 0.42, 0.05, 0.16));
        pins(g, 13, 0.3, 1.2);
        pins(g, 13, -0.3, 1.2);
      }),
      0.75,
    ),
  'PCB design': () =>
    tilted(
      board(1.15, 0.95, (g) => {
        for (const [x, z] of [[-0.48, -0.38], [0.48, -0.38], [-0.48, 0.38], [0.48, 0.38]]) g.add(tube(0.055, 0.056, paint.gold, x, 0, z));
        g.add(box(0.3, 0.06, 0.3, paint.black, 0.05, 0.05, 0.02));
        for (const x of [-0.36, -0.24]) g.add(tube(0.075, 0.2, paint.graphite, x, 0.12, 0.2), tube(0.076, 0.02, paint.steel, x, 0.22, 0.2));
        for (let i = 0; i < 5; i++) g.add(box(0.05, 0.03, 0.09, paint.white, 0.34, 0.04, -0.2 + i * 0.12));
      }),
      0.95,
    ),
  'Motor control': () => {
    const shaft = group(tube(0.05, 0.4, paint.steel), box(0.16, 0.05, 0.36, paint.gold, 0, 0.15, 0), tube(0.09, 0.08, paint.gold, 0, 0.15, 0));
    shaft.position.set(0, 0.68, 0.1);
    const g = group(tube(0.33, 0.62, paint.steel, 0, -0.32, 0), tube(0.35, 0.34, paint.gold, 0, 0.18, 0), tube(0.335, 0.06, paint.black, 0, -0.64, 0), tube(0.12, 0.1, paint.steel, 0, 0.4, 0.1), shaft);
    g.add(box(0.06, 0.16, 0.02, paint.copper, 0.12, -0.72, 0), box(0.06, 0.16, 0.02, paint.copper, -0.12, -0.72, 0));
    const o = group(g);
    g.rotation.set(0.5, 0, -0.75);
    o.userData.tick = (t) => (shaft.rotation.y = t * 5);
    return o;
  },
  Sensors: () => {
    // An infrared rangefinder: two eyes on a small board.
    const lens = new THREE.MeshPhysicalMaterial({ color: 0x24081c, roughness: 0.08, clearcoat: 1, emissive: 0xff1a10, emissiveIntensity: 1 });
    const g = group(box(1.2, 0.5, 0.06, paint.green));
    for (const x of [-0.33, 0.33]) g.add(lay(tube(0.215, 0.26, paint.steel, x, 0, 0.14), Math.PI / 2), mesh(new THREE.CircleGeometry(0.17, 32), lens, x, 0, 0.275));
    for (let i = 0; i < 4; i++) g.add(box(0.03, 0.2, 0.03, paint.gold, -0.12 + i * 0.08, -0.32, 0.02));
    g.userData.tick = (t) => (lens.emissiveIntensity = 0.3 + Math.max(0, Math.sin(t * 4)) * 0.6);
    return g;
  },
  'C++ firmware': () => tilted(dip('C++'), 0.8),
  'Thermal & power': () => {
    const g = group(box(0.86, 0.06, 0.86, paint.white, 0, -0.3, 0), box(0.86, 0.06, 0.86, paint.white, 0, -0.14, 0));
    for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) g.add(box(0.07, 0.1, 0.07, paint.copper, -0.33 + i * 0.132, -0.22, -0.33 + k * 0.132));
    for (let i = 0; i < 11; i++) g.add(box(0.025, 0.3, 0.86, paint.steel, -0.42 + i * 0.084, 0.05, 0));
    const f = fanBlades();
    f.position.y = 0.28;
    g.add(f, lay(mesh(new THREE.TorusGeometry(0.44, 0.03, 8, 40), paint.black, 0, 0.28, 0), Math.PI / 2), tube(0.025, 0.5, paint.red, 0.62, -0.3, 0.2), tube(0.025, 0.5, paint.black, 0.62, -0.3, 0.3));
    g.children.slice(-2).forEach((w) => (w.rotation.z = Math.PI / 2));
    g.userData.tick = (t) => (f.rotation.y = t * 9);
    return tiltKeep(g, 0.45);
  },
  React: () => {
    // Components in orbit around a core.
    const g = group(mesh(new THREE.SphereGeometry(0.13, 28, 18), shine(0x61dafb, 1.1))),
      bits = [];
    for (let i = 0; i < 3; i++) {
      const o = group(mesh(new THREE.TorusGeometry(0.62, 0.024, 10, 90), shine(0x3fb6dc, 0.9)));
      o.children[0].scale.y = 0.4;
      const e = mesh(new THREE.SphereGeometry(0.05, 14, 10), paint.white);
      bits.push(e);
      o.add(e);
      o.rotation.z = (i * Math.PI) / 3;
      g.add(o);
    }
    g.userData.tick = (t) => bits.forEach((e, i) => e.position.set(Math.cos(t * 1.7 + i * 2) * 0.62, Math.sin(t * 1.7 + i * 2) * 0.248, 0));
    g.userData.tick(0);
    return g;
  },
  TypeScript: () => tilted(keycap('TS', paint.blue), 0.95),
  'Next.js': () => {
    // Pages rendered in layers.
    const g = new THREE.Group();
    [0, 1, 2].forEach((i) => {
      const p = group(box(1.0, 0.68, 0.035, i ? paint.graphite : paint.white), box(1.0, 0.1, 0.045, i ? paint.black : paint.graphite, 0, 0.29, 0));
      if (!i) for (const [y, w] of [[0.1, 0.6], [-0.02, 0.76], [-0.13, 0.44]]) p.add(box(w, 0.05, 0.045, paint.graphite, (w - 0.8) / 2, y, 0));
      p.position.set(i * 0.13 - 0.13, i * 0.13 - 0.13, -i * 0.26 + 0.2);
      g.add(p);
    });
    return g;
  },
  Databases: () => {
    const g = new THREE.Group();
    [-0.38, 0, 0.38].forEach((y, i) =>
      g.add(tube(0.48, 0.3, paint.graphite, 0, y, 0, 44), tube(0.485, 0.03, shine(GOLD, 1.3), 0, y + 0.09, 0, 44), mesh(new THREE.SphereGeometry(0.03, 10, 8), shine(0x37d67a, 1.5), 0.2 + i * 0.05, y - 0.04, 0.45 - i * 0.03)),
    );
    return tilted(g, 0.3);
  },
  'three.js': () => {
    const solid = mesh(new THREE.IcosahedronGeometry(0.4, 0), M(GOLD, 0.25, 1, { flatShading: true }));
    const wire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.68, 1)), new THREE.LineBasicMaterial({ color: 0xe6cf9f, transparent: true, opacity: 0.55 }));
    const g = group(solid, wire);
    g.userData.tick = (t) => {
      solid.rotation.set(t * 0.5, t * 0.7, 0);
      wire.rotation.set(-t * 0.2, t * 0.25, 0);
    };
    return g;
  },
  'Mobile apps': () => {
    const g = group(box(0.62, 1.24, 0.07, paint.graphite), box(0.55, 1.16, 0.075, M(0x0c1220, 0.25)));
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) g.add(box(0.12, 0.12, 0.02, shine([0xc9a96e, 0x4b8df0, 0x37d67a, 0xe8e4d9][(x + y * 2) % 4], 0.8), -0.17 + x * 0.17, 0.38 - y * 0.19, 0.045));
    g.add(box(0.2, 0.02, 0.02, paint.white, 0, -0.5, 0.045));
    return g;
  },
  'Automated testing': () => {
    const s = new THREE.Shape();
    [[-0.36, 0.02], [-0.24, 0.14], [-0.08, -0.03], [0.26, 0.34], [0.38, 0.22], [-0.08, -0.25]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const tick = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), M(0x27b567, 0.35, 0.2), 0, -0.03, -0.06);
    const arc = mesh(new THREE.TorusGeometry(0.62, 0.05, 12, 60, Math.PI * 1.7), paint.steel);
    const g = group(tick, arc);
    g.userData.tick = (t) => (arc.rotation.z = -t * 1.2);
    return g;
  },
  'Google Apps Script': () => {
    // A spreadsheet that fills itself in.
    const g = group(box(1.05, 0.05, 0.9, paint.white)),
      cells = [];
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 4; c++) {
        const o = box(0.21, 0.06, 0.13, M(r ? 0xd8e9dc : 0x1f8f54, 0.6), -0.36 + c * 0.24, 0.05, -0.33 + r * 0.165);
        cells.push(o);
        g.add(o);
      }
    g.userData.tick = (t) => cells.forEach((o, i) => (o.scale.y = 1 + (i > 3 ? Math.max(0, Math.sin(t * 2 - i * 0.45)) * 2.4 : 1.2)));
    return tiltKeep(g, 0.85);
  },
};
function tiltKeep(o, x) {
  const g = tilted(o, x);
  g.userData.tick = o.userData.tick;
  return g;
}
export const toolFor = (label) => TOOLS[label]?.();
