// What hangs in the air of the hall: the haze a spotlight shows, the dust
// sinking through it, and the sparks two steel blades throw when they meet.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

// Specks are drawn after the lens has done its work on solid things, on a layer
// of their own, so each checks for itself whether something stands in front of
// it, and spreads by how far it is out of focus.
export const AIR = 1;
const inAir = () => ({
  tDepth: { value: null },
  clip: { value: new THREE.Vector2(0.1, 100) },
  view: { value: new THREE.Vector2(1, 1) },
  solid: { value: 0 },
  focus: { value: 6 },
  aperture: { value: 0 },
});
const HIDDEN = /* glsl */ `uniform sampler2D tDepth; uniform vec2 clip, view; uniform float solid; varying float far;
  void hide() { if (solid > 0. && clip.x * clip.y / (clip.y - texture2D(tDepth, gl_FragCoord.xy / view).r * (clip.y - clip.x)) < far) discard; }`;

/** The visible cone of a spotlight; it follows the lamp and its angle. */
export function beamOf(lamp) {
  const long = lamp.position.length() + 0.5,
    material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { k: { value: 0 } },
      vertexShader:
        'varying vec3 n; varying vec3 e; varying float h; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); h = uv.y; gl_Position = projectionMatrix * v; }',
      // Haze thins with the square of the distance from the lamp.
      fragmentShader:
        'uniform float k; varying vec3 n; varying vec3 e; varying float h; void main(){ float d = 1.15 - h; float f = pow(abs(dot(n,e)), 2.6) * smoothstep(0., .4, h) * .05 / (d * d + .08); gl_FragColor = vec4(vec3(1.,.86,.66) * f * k, 1.); }',
    }),
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 1, 1, 64, 1, true).translate(0, -0.5, 0), material),
    way = new THREE.Vector3();
  return {
    mesh,
    set(l, k) {
      material.uniforms.k.value = k;
      mesh.position.copy(l.position);
      way.copy(l.position).sub(l.target.position).normalize();
      mesh.quaternion.setFromUnitVectors(UP, way);
      const r = Math.tan(l.angle * 0.86) * long;
      mesh.scale.set(r, long, r);
    },
  };
}

/** Dust: sinks slowly, turns in the air, and shows only where the lamp finds it. */
export function dustIn(lamp, n) {
  const home = new Float32Array(n * 3),
    seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * 6;
    home.set([Math.cos(a) * r, Math.random() * 9, Math.sin(a) * r], i * 3);
    seed[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(home, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const u = {
    ...inAir(),
    time: { value: 0 },
    k: { value: 0 },
    from: { value: new THREE.Vector3() },
    way: { value: new THREE.Vector3() },
    edge: { value: 0.9 },
  };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: u,
      vertexShader: /* glsl */ `attribute float seed; uniform float time, edge, k, focus, aperture, solid; uniform vec2 view; uniform vec3 from, way; varying float a; varying float far;
        void main() {
          vec3 p = position; float s = seed * 40.;
          p.y = mod(p.y - time * (.02 + seed * .035), 9.);
          p += vec3(sin(time * .13 + s) + .4 * sin(time * .31 + s * 2.), .25 * sin(time * .21 + s * 3.), cos(time * .11 + s * 1.7)) * .5;
          vec4 v = modelViewMatrix * vec4(p, 1.);
          float lit = smoothstep(edge, edge + .035, dot(normalize(p - from), way));
          // A flake flashes when it turns its flat side to the lamp.
          float flash = .35 + .65 * pow(.5 + .5 * sin(time * (.5 + seed) + s * 5.), 3.);
          far = -v.z;
          float size = view.y * projectionMatrix[1][1] * .0055 / far,
            soft = solid * min(aperture * abs(1. - focus / far), .013) * view.y * 2.;
          gl_PointSize = clamp(size + soft, 1.6, view.y * .03);
          // The same light over a wider disc is fainter.
          a = k * .8 * (.02 + lit) * flash * min(1., size * size / (gl_PointSize * gl_PointSize) * 2.4) * smoothstep(.4, 1.6, far);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader:
        HIDDEN +
        'varying float a; void main(){ hide(); float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.,.86,.64) * a * smoothstep(1., .2, d), 1.); }',
    }),
  );
  points.frustumCulled = false;
  points.layers.set(AIR);
  return {
    points,
    look: u,
    set(l, time, k, w, h) {
      points.visible = k > 0.01;
      u.time.value = time;
      u.k.value = k * 0.8;
      u.view.value.set(w, h);
      u.from.value.copy(l.position);
      u.way.value.copy(l.target.position).sub(l.position).normalize();
      u.edge.value = Math.cos(l.angle);
    },
  };
}

/** Sparks: thrown at the blow, falling and bouncing once, cooling as they go. */
export function sparksFrom(n) {
  const speed = new Float32Array(n * 6),
    tail = new Float32Array(n * 2),
    life = new Float32Array(n * 2),
    side = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283,
      v = 1.5 + Math.random() ** 2 * 7,
      up = 0.15 + Math.random() * 0.75,
      flat = Math.sqrt(1 - up * up),
      l = 0.25 + Math.random() * 0.8,
      along = Math.random() * 2 - 1;
    for (const e of [0, 1]) {
      speed.set([Math.cos(a) * flat * v, up * v, Math.sin(a) * flat * v], i * 6 + e * 3);
      tail[i * 2 + e] = e;
      life[i * 2 + e] = l;
      side[i * 2 + e] = along;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(speed, 3));
  geometry.setAttribute('tail', new THREE.BufferAttribute(tail, 1));
  geometry.setAttribute('life', new THREE.BufferAttribute(life, 1));
  geometry.setAttribute('side', new THREE.BufferAttribute(side, 1));
  const u = { ...inAir(), t: { value: 0 } },
    lines = new THREE.LineSegments(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: /* glsl */ `attribute float tail, life, side; uniform float t; varying vec3 c; varying float far;
          void main() {
            float s = max(0., t - tail * .035), g = 9.;
            vec3 v = position;
            float land = (v.y + sqrt(v.y * v.y + 2. * g * .08)) / g;
            vec3 p = vec3(v.x * s, 0., v.z * s);
            if (s < land) p.y = v.y * s - .5 * g * s * s;
            else { float b = s - land, w = (g * land - v.y) * .38; p = vec3(v.x * (land + b * .55), max(-.08 + w * b - .5 * g * b * b, -.08), v.z * (land + b * .55)); }
            p += vec3(.7071, 0., .7071) * side; // from all along the blade
            float old = clamp(s / life, 0., 1.);
            c = mix(vec3(14., 9., 4.), vec3(4., .7, .08), old) * (1. - old) * (1. - tail);
            vec4 at = modelViewMatrix * vec4(p, 1.);
            far = -at.z;
            gl_Position = projectionMatrix * at;
          }`,
        fragmentShader: HIDDEN + 'varying vec3 c; void main(){ hide(); gl_FragColor = vec4(c, 1.); }',
      }),
    );
  lines.frustumCulled = false;
  lines.layers.set(AIR);
  return {
    lines,
    look: u,
    /** @param t seconds since the blow; at where robot 311 stood then */
    set(t, at) {
      lines.visible = t > 0 && t < 1.1;
      u.t.value = t;
      lines.position.set(at.x + 1.24 * Math.SQRT1_2, 0.5, at.z - 1.24 * Math.SQRT1_2);
    },
  };
}
