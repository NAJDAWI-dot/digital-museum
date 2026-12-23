// What makes the museum's photographs live. `picture` runs inside every frame:
// gold leaf that turns over into the photo, then water under the pointer and
// cloth in the wind of a fast scroll. `swirl` is the photo viewer: the picture
// breaks into golden tiles that settle as the next one.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // Beaten gold: broad folds, fine wrinkles, and a light that wanders over it.
  vec3 leaf(vec2 p, float lit) {
    float fold = noise(p * 5.) * .6 + noise(p * 17.) * .28 + noise(p * 60.) * .12;
    float glint = pow(clamp(1. - abs(fract(p.x * .35 + p.y * .22 - lit) - .5) * 2., 0., 1.), 7.);
    return mix(vec3(.30, .19, .07), vec3(.86, .66, .34), fold) + vec3(1., .86, .56) * glint * (.25 + fold * .5);
  }
`;

const DROPS = 6; // ripples alive at once
const pane = new THREE.PlaneGeometry(2, 2);
pane.userData.shared = true;

const pictureShader = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D map;
    uniform float turned, time, aspect, wind, own;
    uniform vec2 from;
    uniform vec4 drops[${DROPS}]; // x, y, age, strength
    ${NOISE}
    void main() {
      vec2 uv = vUv, wide = vec2(aspect, 1.);

      // Cloth: the middle lags behind the edges.
      uv.y += wind * sin(uv.x * 3.1416) * .09 + wind * sin(uv.x * 9. + time * 7.) * .012;
      uv.x += wind * sin(uv.y * 8. + time * 6.) * .012;

      // Water: rings spreading from where the pointer has been.
      vec2 push = vec2(0.);
      for (int i = 0; i < ${DROPS}; i++) {
        vec4 d = drops[i];
        if (d.w <= 0.) continue;
        vec2 away = (vUv - d.xy) * wide;
        float r = length(away) + 1e-4, front = d.z * .62;
        float ring = sin((r - front) * 34.) * exp(-abs(r - front) * 9.) * exp(-d.z * 1.7) * d.w;
        push += away / r * ring;
      }
      uv -= push * .034 / wide;
      uv = clamp(uv, .002, .998);
      vec3 photo = vec3(texture2D(map, uv - push * .006).r, texture2D(map, uv).g, texture2D(map, uv + push * .006).b);
      photo += vec3(1., .82, .5) * pow(clamp(dot(push, vec2(.7, .7)), 0., 1.), 2.) * .9;
      photo *= 1. - abs(wind) * .18 * cos(uv.x * 9. + time * 7.);
      vec3 color = photo;

      if (turned < 1.) {
        // Square leaves, turning over one after another away from a corner.
        vec2 many = vec2(floor(9. * sqrt(aspect) + .5), 0.);
        many.y = max(3., floor(many.x / aspect + .5));
        vec2 cell = floor(vUv * many), at = fract(vUv * many) - .5;
        float seed = hash(cell + own);
        float wait = length(((cell + .5) / many - from) * wide) / length(wide);
        float p = clamp((turned * 1.75 - wait - seed * .2) / .5, 0., 1.);
        p = p * p * (3. - 2. * p);
        float c = cos(p * 3.1416), thin = max(abs(c), .001);
        float x = at.x / thin;
        vec2 there = (cell + vec2(x, at.y) + .5) / many;
        float light = .55 + .45 * thin + (1. - thin) * .5 * sin(p * 3.1416);
        vec3 back = leaf(there * wide * 1.6 + own + seed * .15, time * .16 + seed * .06);
        back *= .82 + .3 * seed;
        // The seams between leaves.
        back *= 1. - .35 * smoothstep(.46, .5, max(abs(x), abs(at.y)));
        color = c > 0. ? back : mix(texture2D(map, there).rgb, back, 1. - smoothstep(.5, .85, p));
        color *= light;
        if (abs(x) > .5) color = vec3(.05, .04, .03);
        // Sparks along the turning edge.
        float busy = p * (1. - p) * 4.;
        vec2 dust = floor(vUv * wide * 90.);
        color += vec3(1., .8, .45) * step(.985, hash(dust + floor(time * 14.))) * busy * 1.3;
      }
      gl_FragColor = vec4(color, 1.);
    }
  `,
};

// live.current: the <img> in the frame, or null
// data: { born } — when the frame was hung, if it opens in front of the visitor
export async function picture(kit, { born }, live) {
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = {
    map: { value: null },
    turned: { value: -0.18 * Math.random() }, // neighbours fall out of step
    own: { value: 1 + Math.random() * 40 },
    time: { value: 0 },
    aspect: { value: 1.3 },
    wind: { value: 0 },
    from: { value: new THREE.Vector2(Math.random() > 0.5 ? 0 : 1, 1) },
    drops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
  const sheet = new THREE.Mesh(pane, new THREE.ShaderMaterial({ ...pictureShader, uniforms: u, depthTest: false }));
  sheet.userData.shared = true;
  sheet.frustumCulled = false;
  scene.add(sheet);

  // Leaf goes on every picture except those the visitor was already looking at
  // when the 3D arrived.
  const place = live.current?.getBoundingClientRect(),
    now = performance.now(),
    late = now - kit.hung < 600 && !(now - born < 700),
    met = late && live.current?.complete && place?.top < innerHeight * 0.8 && place?.bottom > 0;
  let act = met ? 'open' : 'covered', // covered, turning, open
    top = null,
    wind = 0,
    print = null,
    printed = '',
    next = 0,
    was = null,
    looked = null,
    calmSince = 0;
  const show = (on, covered = false) => {
    const frame = live.current?.closest('.frame');
    frame?.classList.toggle('is-live', on);
    frame?.classList.toggle('is-covered', covered);
  };
  // The photo as the frame shows it: same crop, no bigger than needed.
  function develop(img, w, h) {
    const key = `${img.currentSrc}|${Math.round(w)}`;
    if (printed === key) return;
    printed = key;
    const k = Math.min(kit.lite ? 1.5 : 1.75, devicePixelRatio) * 1.05,
      c = document.createElement('canvas');
    c.width = Math.max(2, Math.min(1400, Math.round(w * k)));
    c.height = Math.max(2, Math.round((c.width * h) / w));
    const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight),
      iw = img.naturalWidth * s,
      ih = img.naturalHeight * s;
    const paint = c.getContext('2d');
    paint.drawImage(img, (c.width - iw) / 2, (c.height - ih) / 2, iw, ih);
    // Another site's photo may be shown but not drawn in 3D. Reading a pixel
    // throws in that case, and the plain photo stays.
    if (new URL(img.currentSrc, location.href).origin !== location.origin) paint.getImageData(0, 0, 1, 1);
    print?.dispose();
    print = new THREE.CanvasTexture(c);
    print.generateMipmaps = false;
    print.minFilter = THREE.LinearFilter;
    u.map.value = print;
  }
  return {
    scene,
    camera,
    dispose() {
      show(false);
      print?.dispose();
    },
    // Asked before every frame; most of the time there is nothing to draw and
    // the plain, sharp <img> underneath is what the visitor sees.
    rest(r, pointer, now) {
      const img = live.current;
      if (!img?.complete || !img.naturalWidth) return true;
      const dt = Math.max(0.008, now - (looked ?? now));
      looked = now;
      const speed = top === null ? 0 : (r.top - top) / innerHeight / dt;
      top = r.top;
      wind += (clamp(speed * 0.16, -1, 1) - wind) * (1 - Math.exp(-dt * 7));
      const part = (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height;
      if (act === 'covered' && part > (r.height > innerHeight * 0.7 ? 0.25 : 0.4)) act = 'turning';
      const wet = u.drops.value.some((d) => d.w > 0);
      const busy = act !== 'open' || (pointer.inside && pointer.moved) || wet || Math.abs(wind) > 0.05;
      if (busy) calmSince = now;
      if (now - calmSince > 0.1) {
        show(false);
        // Let go of the graphics memory of pictures nobody is touching.
        if (now - calmSince > 4) print?.dispose();
        return true;
      }
      develop(img, img.offsetWidth, img.offsetHeight);
      return false;
    },
    pose(s, pointer) {
      u.time.value = s.t % 1000;
      u.aspect.value = s.aspect;
      u.wind.value = act === 'open' ? wind : 0;
      if (act === 'turning') {
        u.turned.value += s.dt / 2.1;
        if (u.turned.value >= 1) {
          u.turned.value = 1;
          act = 'open';
        }
      } else if (act === 'open') u.turned.value = 1;
      show(true, act !== 'open');
      for (const d of u.drops.value) {
        if (d.w <= 0) continue;
        d.z += s.dt;
        if (d.z > 2.6) d.w = 0;
      }
      if (act === 'open' && pointer.inside) {
        const x = (pointer.x + 1) / 2,
          y = (pointer.y + 1) / 2,
          gone = was ? Math.hypot((x - was[0]) * s.aspect, y - was[1]) : 1;
        if (gone > 0.09) {
          u.drops.value[next].set(x, y, 0, was ? Math.min(1, 0.45 + gone * 1.6) : 0.9);
          next = (next + 1) % DROPS;
          was = [x, y];
        }
      } else was = null;
    },
  };
}

// ---------- the viewer ----------
const swirlShader = {
  vertexShader: /* glsl */ `
    attribute vec2 cell;
    attribute vec3 seed;
    uniform vec2 many, sizeA, sizeB;
    uniform float gone, way, time;
    varying vec2 vUv;
    varying float vP, vLit;
    void main() {
      float wait = (way > 0. ? cell.x : 1. - cell.x) * .42 + seed.x * .2;
      float p = clamp((gone * 1.62 - wait) / 1., 0., 1.);
      p = p * p * p * (p * (p * 6. - 15.) + 10.);
      vP = p;
      vUv = cell + position.xy / many;
      vec2 size = mix(sizeA, sizeB, p);
      float air = sin(p * 3.14159);
      // Each tile turns right over once, about its own axis.
      float a = p * 6.28318;
      vec3 axis = normalize(vec3(seed.y - .5, seed.z - .2, (seed.x - .5) * .7));
      vec3 v = vec3(position.xy * size / many * (1.003 - air * .3), 0.);
      v = v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1. - cos(a));
      vLit = abs(cos(a) + axis.z * axis.z * (1. - cos(a)));
      vec3 at = vec3((cell - .5) * size, 0.);
      // Up into a slow whirl, and down again.
      float turn = air * (1.1 + seed.y * 1.6) * -way, c = cos(turn), s = sin(turn);
      at.xz = mat2(c, s, -s, c) * at.xz;
      at.xy += (seed.yz - .5) * air * 2.1;
      at.x -= way * air * (.5 + seed.z) * .9;
      at.z += air * (seed.x * 2.6 - .3);
      at.y += sin(time * 1.3 + seed.x * 40.) * air * .16;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at + v, 1.);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D mapA, mapB;
    uniform float time, dim, sink, first;
    varying vec2 vUv;
    varying float vP, vLit;
    ${NOISE}
    void main() {
      vec3 gold = leaf(vUv * 2.4, time * .25);
      vec3 a = mix(texture2D(mapA, vUv).rgb, pow(gold, vec3(2.2)), first);
      vec3 photo = vP < .5 ? a : texture2D(mapB, vUv).rgb;
      float air = sin(vP * 3.14159);
      vec3 color = mix(photo, pow(gold, vec3(2.)), smoothstep(.25, .95, air) * .85) * mix(1., .35 + vLit * .9, air);
      gl_FragColor = vec4(color * dim * exp(-vUv.y * sink), 1.);
      #include <colorspace_fragment>
    }
  `,
};

// data: { images }, live.current: { idx, way, pull } — pull is how far a drag
// has gone, -1..1, towards the picture on that side (pull > 0: the next one).
export async function swirl(kit, { images }, live) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  const cols = kit.lite ? 26 : 44,
    rows = kit.lite ? 20 : 30,
    n = cols * rows;
  const tile = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  tile.index = quad.index;
  tile.setAttribute('position', quad.attributes.position);
  const cell = new Float32Array(n * 2),
    seed = new Float32Array(n * 3).map(() => Math.random());
  for (let i = 0; i < n; i++) cell.set([((i % cols) + 0.5) / cols, (Math.floor(i / cols) + 0.5) / rows], i * 2);
  tile.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2));
  tile.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 3));
  tile.instanceCount = n;

  const most = kit.lite ? 1100 : 1800,
    at = (i) => images[(i + images.length) % images.length],
    load = (i) => kit.picture(at(i), most);
  let shown = live.current.idx,
    coming = shown;
  const start = await load(shown);
  const u = {
    many: { value: new THREE.Vector2(cols, rows) },
    sizeA: { value: new THREE.Vector2(3, 2) },
    sizeB: { value: new THREE.Vector2(3, 2) },
    gone: { value: 0 },
    way: { value: 1 },
    time: { value: 0 },
    dim: { value: 1 },
    sink: { value: 0 }, // the reflection fades with depth
    first: { value: 1 },
    mapA: { value: start },
    mapB: { value: start },
  };
  const photo = new THREE.Mesh(tile, new THREE.ShaderMaterial({ ...swirlShader, uniforms: u, side: THREE.DoubleSide }));
  // The same tiles again, upside down in the polished floor.
  const mirror = new THREE.Mesh(tile, new THREE.ShaderMaterial({ ...swirlShader, uniforms: { ...u, dim: { value: 0.16 }, sink: { value: 5.5 } }, side: THREE.DoubleSide }));
  photo.frustumCulled = mirror.frustumCulled = false;
  const hall = new THREE.Group();
  hall.add(photo);
  const low = new THREE.Group();
  low.scale.y = -1;
  low.add(mirror);
  const gilt = new THREE.MeshStandardMaterial({ color: 0xc79a4e, roughness: 0.34, metalness: 0.75, emissive: 0x2c1b06 });
  const bars = [0, 1, 2, 3].map(() => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.12), gilt);
    hall.add(b);
    return b;
  });
  const fleck = new Float32Array((kit.lite ? 60 : 160) * 3).map((_, i) => (Math.random() - 0.5) * [11, 6, 5][i % 3]);
  const flecks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fleck, 3)),
    new THREE.PointsMaterial({ color: 0xffd394, size: 0.022, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  const key = new THREE.PointLight(0xffe2b4, 60, 20, 1.4);
  key.position.set(1.5, 4, 4);
  scene.add(hall, low, flecks, key);

  let busy = true, // tiles in the air
    asking = false,
    broken = null, // a photo the scene may not have: leave it to the plain viewer
    peek = 0; // how far a drag has loosened the picture
  const size = (t, room) => {
    const a = t.image.width / t.image.height;
    return a > room.x / room.y ? [room.x, room.x / a] : [room.y * a, room.y];
  };
  const room = new THREE.Vector2();
  const turnTo = (to, way) => {
    asking = true;
    load(to).then(
      (t) => {
        asking = false;
        u.mapB.value = t;
        u.way.value = way;
        coming = to;
        u.gone.value = peek * 0.3; // carry on from where a drag let go
        peek = 0;
        busy = true;
      },
      (error) => (broken = error),
    );
  };
  // Have the neighbours ready, and put the rest away.
  const ahead = () => {
    const keep = [shown, shown + 1, shown - 1];
    keep.forEach((i) => load(i).catch(() => {}));
    const kept = keep.map(at);
    images.forEach((src) => kept.includes(src) || kit.forget(src, most));
  };
  ahead();
  return {
    scene,
    camera,
    dispose: () => images.forEach((src) => kit.forget(src, most)),
    pose(s) {
      if (broken) throw broken;
      const D = 9,
        H = 2 * D * Math.tan((camera.fov * Math.PI) / 360),
        px = H / s.h;
      room.set(Math.min(H * s.aspect - 36 * px, H * s.aspect * 0.8), Math.max(H * 0.3, (s.h - 250) * px));
      const want = live.current;
      if (busy) {
        // A visitor already asking for another photo doesn't wait for this one.
        u.gone.value = Math.min(1, u.gone.value + (s.dt / 1.55) * (want.idx !== coming ? 2.2 : 1));
        if (u.gone.value >= 1) {
          busy = false;
          shown = coming;
          u.mapA.value = u.mapB.value;
          u.first.value = 0;
          u.gone.value = 0;
          ahead();
        }
      } else if (want.idx !== shown && !asking) turnTo(want.idx, want.way);
      // Pulling at the picture shakes its tiles loose before it lets go.
      const pull = busy || asking ? 0 : want.pull;
      peek += (Math.abs(pull) - peek) * (1 - Math.exp(-s.dt * 12));
      if (!busy) {
        if (pull) u.way.value = Math.sign(pull) * want.side;
        u.gone.value = peek * 0.3;
        if (!asking) u.mapB.value = u.mapA.value;
      }
      u.time.value = s.t % 1000;
      u.sizeA.value.set(...size(u.mapA.value, room));
      u.sizeB.value.set(...size(u.mapB.value, room));
      const g = busy ? u.gone.value : 0,
        k = g * g * (3 - 2 * g),
        w = THREE.MathUtils.lerp(u.sizeA.value.x, u.sizeB.value.x, k),
        h = THREE.MathUtils.lerp(u.sizeA.value.y, u.sizeB.value.y, k),
        b = 0.075;
      bars.forEach((o, i) => {
        const side = i % 2 ? 1 : -1;
        if (i < 2) {
          o.scale.set(w + b * 2, b, 1);
          o.position.set(0, side * (h / 2 + b / 2), 0);
        } else {
          o.scale.set(b, h, 1);
          o.position.set(side * (w / 2 + b / 2), 0, 0);
        }
      });
      const up = 48 * px;
      hall.position.y = up;
      hall.rotation.set(-s.py * 0.07, s.px * 0.12 + Math.sin(s.t * 0.4) * 0.012, 0);
      low.rotation.copy(hall.rotation);
      low.position.y = up - h - b * 2 - 0.16;
      flecks.rotation.y = s.t * 0.03 + s.px * 0.05;
      camera.position.set(0, 0, D);
      camera.lookAt(0, 0, 0);
    },
  };
}
