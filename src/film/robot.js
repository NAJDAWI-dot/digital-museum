// Sumo robot 311, from its real CAD assembly (public/film/sumo.glb, slimmed down for the web).
// Colours, tyres and the number plate follow the project photos.
// The robot faces +z, sits on y = 0 and is about 2.4 wide.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { resolveAsset } from '../lib/assets';

// CAD millimetres (x right, y back, z up) to scene units.
const K = 0.012,
  FLOOR = 57.26;
const TO_SCENE = new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(K, K, K));
const mm = (x, y, z) => new THREE.Vector3(x * K, (z + FLOOR) * K, -y * K);

function brushed() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a2a2a2';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    const v = (135 + Math.random() * 50) | 0,
      x = Math.random() * 256,
      y = Math.random() * 256;
    g.strokeStyle = `rgba(${v},${v},${v},.4)`;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 40 + Math.random() * 160, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// The CAD file has no texture coordinates: project them from the side each face looks at.
function boxUV(geo) {
  const p = geo.attributes.position,
    n = geo.attributes.normal,
    uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i));
    uv[i * 2] = x > y && x > z ? p.getZ(i) : p.getX(i);
    uv[i * 2 + 1] = y > x && y > z ? p.getZ(i) : p.getY(i);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// The files store positions as packed integers; unpack them to plain floats so
// they can be transformed.
function unpack(mesh) {
  const from = mesh.geometry,
    p = from.attributes.position,
    xyz = new Float32Array(p.count * 3),
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++)
    v.fromBufferAttribute(p, i)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(xyz, i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setIndex(from.index);
  return geo;
}

export async function loadModel(path, manager, materialFor) {
  const { scene } = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync(resolveAsset(path));
  const out = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const geo = toCreasedNormals(unpack(o), 0.55);
    geo.applyMatrix4(TO_SCENE);
    boxUV(geo);
    const mesh = new THREE.Mesh(geo, materialFor(o.name));
    mesh.name = o.name;
    mesh.castShadow = mesh.receiveShadow = true;
    out.push(mesh);
  });
  return out;
}

// Parts a shape in two: a triangle is taken when all its corners are wanted.
function cut(geo, want) {
  const p = geo.attributes.position,
    halves = [[], []];
  for (let i = 0; i < p.count; i += 3) {
    const corners = [i, i + 1, i + 2];
    halves[corners.every((n) => want(p.getY(n) + FLOOR * K, p.getZ(n))) ? 0 : 1].push(...corners);
  }
  const [taken, left] = halves.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(geo.attributes)) {
      const out = new Float32Array(list.length * a.itemSize);
      list.forEach((from, to) => out.set(a.array.subarray(from * a.itemSize, (from + 1) * a.itemSize), to * a.itemSize));
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    return g;
  });
  return { taken, left };
}

const OFFSET = {
  // where each group floats to when the robot comes apart
  chassis: [0, 0, 0],
  blade: [0, 0, 0], // cut from the chassis, so it can be told apart from it
  shell: [0, 2.2, -0.2],
  sensors: [0, 0.5, 1.05],
  battery: [0, 1.75, 0.1],
  brain: [0, 1.3, -0.2],
  drivers: [0, 1.0, -0.2],
  line: [0, -0.3, 1.15],
  motorsL: [0.75, 0, 0],
  motorsR: [-0.75, 0, 0],
  wheelsL: [1.75, 0, 0],
  wheelsR: [-1.75, 0, 0],
};
const WHEELS = [
  [-83.9, -55, -31.2],
  [-83.9, 54, -31.2],
  [-83.8, 0, -32],
  [83.9, -55, -31.2],
  [83.9, 0, -31.2],
  [83.9, 54, -31.2],
];

// `worn`: sheet metal as a workshop leaves it, for a lamp hanging right above it.
export async function loadRobot(manager, { worn = false } = {}) {
  const M = (o) => new THREE.MeshStandardMaterial(o),
    streaks = brushed();
  const alu = M({ color: 0xb4bbc5, metalness: 0.8, roughness: 0.85, roughnessMap: streaks });
  const steel = M(
      worn
        ? { color: 0xb4b8be, metalness: 1, roughness: 1, roughnessMap: streaks }
        : { color: 0xb9bec6, metalness: 1, roughness: 0.34 },
    ),
    black = M({ color: 0x151517, roughness: 0.55 }),
    green = M({ color: 0x1c8a45, roughness: 0.5 });
  const yellow = M({ color: 0xf0a010, roughness: 0.42 }),
    print = M({ color: 0x1b1b1f, roughness: 0.75 }),
    chip = M({ color: 0x2b2d33, roughness: 0.4, metalness: 0.3 });
  const lens = new THREE.MeshPhysicalMaterial({
    color: 0x24081c,
    roughness: 0.08,
    clearcoat: 1,
    emissive: 0xff1a10,
    emissiveIntensity: 0,
  });
  const paint = {
    '9c9c9c': alu,
    bdbdbd: steel,
    c5cde6: steel,
    a4acbd: chip,
    '7b7b7b': steel,
    '7bff7b': green,
    ffbd31: yellow,
    101010: black,
    181818: black,
    '080808': black,
    393939: chip,
    313131: chip,
    tyre: M({ color: 0xa8d800, roughness: 0.62 }),
    hub: M({ color: 0xd4d8de, metalness: 1, roughness: 0.3, side: THREE.DoubleSide }),
  };
  const meshes = await loadModel('film/sumo.glb', manager, (name) => {
    const [g, m] = name.split('__');
    if (g === 'battery' || (g === 'sensors' && m === '9c9c9c')) return print; // printed housing and battery are black on the real robot
    if (g === 'line') return m === '9c9c9c' ? print : chip;
    return paint[m] || steel;
  });

  const base = meshes.find((m) => m.name === 'chassis__9c9c9c'),
    front = base && cut(base.geometry, (y, z) => z > 0.98 && y < 0.3);
  if (front) {
    const blade = new THREE.Mesh(front.taken, base.material);
    blade.name = 'blade__9c9c9c';
    blade.castShadow = blade.receiveShadow = true;
    base.geometry = front.left;
    meshes.push(blade);
  }

  const root = new THREE.Group(),
    parts = {},
    wheels = [];
  for (const [k, o] of Object.entries(OFFSET)) {
    parts[k] = new THREE.Group();
    parts[k].userData.offset = new THREE.Vector3(...o);
    root.add(parts[k]);
  }
  for (const mesh of meshes) {
    const name = mesh.name.split('__')[0],
      w = /^wheel(\d)/.exec(name);
    if (w) {
      const i = +w[1],
        left = WHEELS[i][0] > 0;
      let axle = wheels[i];
      if (!axle) {
        axle = wheels[i] = { spin: new THREE.Group(), left };
        axle.spin.position.copy(mm(...WHEELS[i]));
        parts[left ? 'wheelsL' : 'wheelsR'].add(axle.spin);
        for (const s of [1, -1]) {
          const side = new THREE.Mesh(new THREE.RingGeometry(20.9 * K, 25.1 * K, 48), paint.tyre);
          side.rotation.y = (s * Math.PI) / 2;
          side.position.x = s * 15.25 * K;
          axle.spin.add(side);
        }
      }
      axle.spin.add(mesh);
    } else {
      mesh.position.y = FLOOR * K;
      parts[name].add(mesh);
    }
  }

  // Glowing faces on the three opponent sensors.
  for (const [x, y, z, dx, dy] of [
    [-59.6, -77.3, 22, -0.58, -0.82],
    [-3.7, -85.6, 20.9, 0, -1],
    [53.4, -77.1, 21.5, 0.58, -0.82],
  ]) {
    const o = new THREE.Mesh(new THREE.CircleGeometry(7.4 * K, 32), lens);
    o.position.copy(mm(x + dx * 0.5, y + dy * 0.5, z));
    o.rotation.y = Math.atan2(dx, -dy);
    parts.sensors.add(o);
  }
  {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#b3132b';
    g.beginPath();
    g.roundRect(8, 10, 240, 108, 26);
    g.fill();
    g.fillStyle = '#7ed321';
    for (const x of [34, 222]) {
      g.beginPath();
      g.ellipse(x, 64, 13, 22, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#120608';
    g.font = '700 74px "DM Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('311', 128, 68);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.19), M({ map: t, transparent: true, roughness: 0.5 }));
    o.position.copy(mm(-36, -88.4, -18));
    o.rotation.z = 0.05;
    parts.chassis.add(o);
  }

  const anchor = (g, ...at) => {
    const o = new THREE.Object3D();
    o.position.copy(mm(...at));
    parts[g].add(o);
    return o;
  };
  return {
    root,
    parts,
    lensMaterial: lens,
    anchors: {
      blade: anchor('chassis', -70, -102, -54),
      motors: anchor('motorsL', 60, -62, -38),
      sensors: anchor('sensors', 72, -62, 22),
      brain: anchor('brain', -30, 40, 16),
      drivers: anchor('drivers', 78, 55, 8),
      line: anchor('line', -90, -92, -41),
    },
    explode(k) {
      for (const g of Object.values(parts)) g.position.copy(g.userData.offset).multiplyScalar(k);
    },
    roll(l, r) {
      for (const w of wheels) w.spin.rotation.x = w.left ? l : r;
    },
  };
}

const box = (w, h, d, m, x = 0, y = 0, z = 0, soft = 0.04) => {
  const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(soft, h / 2.1, d / 2.1)), m);
  o.position.set(x, y, z);
  return o;
};
const cyl = (r, h, m, seg = 32) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);

// An opponent of dark anodised plate, not modelled on anyone's robot. Its shape
// is the one ./match.js pushes, tips and drops.
export function buildRival() {
  const g = new THREE.Group(),
    M = (o) => new THREE.MeshStandardMaterial(o),
    plate = M({ color: 0x5b1f1b, metalness: 0.75, roughness: 0.42, roughnessMap: brushed() }),
    dark = M({ color: 0x26272b, metalness: 0.7, roughness: 0.5 }),
    steel = M({ color: 0x8b8e94, metalness: 1, roughness: 0.68 }),
    rub = M({ color: 0x17171a, roughness: 0.88 }),
    red = M({ color: 0x300505, emissive: 0xff2a14, emissiveIntensity: 1.6 });
  g.add(
    box(1.56, 0.6, 1.7, plate, 0, 0.56, -0.1, 0.07),
    box(1.6, 0.05, 1.74, dark, 0, 0.7, -0.1, 0.02),
    box(1.26, 0.13, 1.2, dark, 0, 0.93, -0.15, 0.05),
    box(0.5, 0.04, 0.5, steel, 0, 1.0, -0.3, 0.015),
    box(1.0, 0.05, 0.03, red, 0, 0.6, 0.755, 0.012),
  );
  // Vents, and a bolt at each corner of the lid.
  for (let i = -3; i <= 3; i++) g.add(box(0.05, 0.012, 0.42, rub, i * 0.13, 1.0, 0.22, 0.005));
  for (const x of [-0.7, 0.7])
    for (const z of [-0.85, 0.65]) {
      const b = cyl(0.035, 0.03, steel, 6);
      b.position.set(x, 0.87, z);
      g.add(b);
    }
  const blade = box(2.06, 0.045, 0.7, steel, 0, 0.24, 1.0, 0.012);
  blade.rotation.x = 0.62;
  g.add(blade);
  for (const x of [-0.8, 0.8]) g.add(box(0.05, 0.3, 0.3, dark, x, 0.34, 0.82, 0.012));
  // The axle lies along y before the wheel is laid on its side, so turning y rolls it.
  const wheels = [];
  g.userData.roll = (left, right) => {
    for (const w of wheels) w.rotation.y = -(w.position.x > 0 ? left : right);
  };
  for (const x of [-1, 1])
    for (const z of [-0.6, 0.45]) {
      const w = new THREE.Group(),
        tyre = new THREE.Mesh(new THREE.LatheGeometry(TREAD, 48), rub),
        hub = cyl(0.2, 0.2, steel, 40),
        nut = cyl(0.06, 0.32, dark, 6);
      w.add(tyre, hub, nut);
      for (let i = 0; i < 5; i++) {
        const hole = cyl(0.04, 0.206, rub, 16),
          a = (i / 5) * Math.PI * 2;
        hole.position.set(Math.cos(a) * 0.125, 0, Math.sin(a) * 0.125);
        w.add(hole);
      }
      w.rotation.order = 'ZYX';
      w.rotation.z = Math.PI / 2;
      w.position.set(x * 0.97, 0.33, z);
      wheels.push(w);
      g.add(w);
    }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}
// The section of a tyre, 0.66 across and 0.3 wide, with rounded shoulders.
const TREAD = [
  [0.2, -0.13], [0.26, -0.15], [0.3, -0.145], [0.325, -0.115], [0.33, -0.06], [0.33, 0.06],
  [0.325, 0.115], [0.3, 0.145], [0.26, 0.15], [0.2, 0.13],
].map(([r, y]) => new THREE.Vector2(r, y)); // prettier-ignore
