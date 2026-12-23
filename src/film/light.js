// How the hall's own lamps light its stone. The lines of light along each rib,
// the threads along the archive and the glowing screens are long or large, so
// no ordinary lamp stands in for them: every stone surface works out what it
// receives from each. The stone itself is cut here too, blocks and joints.
import * as THREE from 'three';

function noise() {
  const N = 256,
    c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'),
    img = g.createImageData(N, N),
    at = new Float32Array(N * N);
  // Several sizes of soft random dots, each wrapping round the edges.
  for (let cell = 64, k = 1; cell >= 2; cell /= 2, k *= 0.62) {
    const n = N / cell,
      v = Float32Array.from({ length: n * n }, Math.random),
      s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = Math.floor(x / cell),
          j = Math.floor(y / cell),
          u = s(x / cell - i),
          w = s(y / cell - j),
          p = (a, b) => v[(b % n) * n + (a % n)];
        at[y * N + x] += k * ((p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - w) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * w);
      }
  }
  let lo = Infinity,
    hi = -Infinity;
  for (const v of at) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  at.forEach((v, i) => img.data.set([1, 1, 1].map(() => ((v - lo) / (hi - lo)) * 255).concat(255), i * 4));
  return img;
}

export function grainTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  c.getContext('2d').putImageData(noise(), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * @param hall { rows: z of each rib, half: to its inner face, spring: where the
 *               vault starts, archive: { from, half } }
 */
export function hallLight({ rows, half, spring, archive }) {
  const n = rows.length,
    u = {
      ribZ: { value: rows },
      ribOn: { value: rows.map(() => 0) },
      threadOn: { value: 0 },
      tvAt: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 5, -70)) },
      tvFace: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 1)) },
      tvColor: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
      grain: { value: grainTexture() },
    };
  // cut: 0 plain plaster, 1 blocks of stone, 2 a coffered vault, 3 polished floor
  const light = (material, cut) => {
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHall; varying vec3 vHallN;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvHall = (modelMatrix * vec4(transformed, 1.)).xyz; vHallN = mat3(modelMatrix) * objectNormal;',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          varying vec3 vHall; varying vec3 vHallN;
          uniform float ribZ[${n}]; uniform float ribOn[${n}]; uniform float threadOn;
          uniform vec3 tvAt[4]; uniform vec3 tvFace[4]; uniform vec3 tvColor[4]; uniform sampler2D grain;
          vec2 across(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }
          float joint(float x, float w) { float d = abs(fract(x - .5) - .5), f = fwidth(x); return 1. - smoothstep(w, w + max(f * 1.5, .004), d); }
          // Height of the surface: joints lie deep, the face is a little uneven. a: how light the stone is.
          vec2 stoneAt(vec3 p, vec3 n) {
            vec2 q = across(p, n);
            float rough = texture2D(grain, q * .11).r * .6 + texture2D(grain, q * .53).r * .4, line = 0., tone = 1.;
            #if ${cut} == 1
              float row = floor(q.y / 1.25), x = q.x / 2.6 + .5 * mod(row, 2.);
              line = max(joint(q.y / 1.25, .008), joint(x, .004));
              tone = .84 + .3 * fract(sin(dot(vec2(floor(x), row), vec2(12.98, 78.23))) * 43758.5);
            #elif ${cut} == 2
              float a = atan(p.y - ${spring.toFixed(2)}, p.x) * 24. / 3.14159;
              line = max(joint(a / 2., .012), joint((p.z - ${rows[0].toFixed(1)}) / 2.25, .012));
            #elif ${cut} == 3
              float vein = abs(texture2D(grain, q * .031 + texture2D(grain, q * .09).r * .16).r - .5);
              tone = .75 + 1.5 * smoothstep(.035, 0., vein) + .5 * rough;
            #endif
            return vec2(rough * .02 - line * .035, tone * mix(.72, 1.22, rough) * (1. - line * .55));
          }
          vec3 received(vec3 p, vec3 n) {
            vec3 e = vec3(0.);
            const vec3 warm = vec3(1., .69, .37);
            if (p.z > -58.) {
              vec2 r = p.xy - vec2(0., ${spring.toFixed(2)});
              // The nearest point of the hidden line of light behind each rib.
              vec2 c = r.y < 0. ? vec2(sign(p.x) * ${(half + 0.15).toFixed(2)}, p.y) : vec2(0., ${spring.toFixed(2)}) + normalize(r) * ${(half + 0.15).toFixed(2)};
              float open = ${(half + 0.15).toFixed(2)} - abs(p.x);
              if (n.y > .6) c.y += open * .55;
              for (int i = 0; i < ${n}; i++) {
                if (ribOn[i] <= 0.) continue;
                float dz = p.z - ribZ[i];
                if (abs(dz) > 16.) continue;
                vec3 l = vec3(c, ribZ[i] + sign(dz) * .74) - p;
                float d = length(l);
                e += warm * ribOn[i] * (max(dot(n, l) / d, 0.) * smoothstep(.62, .8, abs(dz)) * .95 / (d + .22) + .05 / (1. + dz * dz * .06));
              }
            } else if (p.z < ${archive.from.toFixed(1)} + .2 && threadOn > 0.) {
              for (int i = 0; i < 4; i++) {
                vec2 l = vec2(i < 2 ? -1. : 1., 0.) * ${(archive.half - 0.1).toFixed(2)} + vec2(0., i == 0 || i == 2 ? .12 : 5.1) - p.xy;
                e += warm * threadOn * (max(dot(n.xy, l), 0.) * .34 / (dot(l, l) + .12) + .02);
              }
            }
            if (p.z < -40.) for (int i = 0; i < 4; i++) {
              vec3 l = tvAt[i] - p; float dd = dot(l, l); l /= sqrt(dd);
              e += tvColor[i] * (max(dot(-l, tvFace[i]), 0.) * max(dot(n, l), 0.) * 25. / (3.14 * dd + 25.) + .012);
            }
            return e;
          }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          vec3 hallN = normalize(vHallN) * (gl_FrontFacing ? 1. : -1.);
          vec2 cutAt = stoneAt(vHall, hallN);
          diffuseColor.rgb *= cutAt.y;
          {
            // Tilt the surface by the slope of its height.
            vec3 px = dFdx(vHall), py = dFdy(vHall), r1 = cross(py, hallN), r2 = cross(hallN, px);
            float det = dot(px, r1), hx = dFdx(cutAt.x), hy = dFdy(cutAt.x);
            vec3 g = sign(det) * (hx * r1 + hy * r2);
            float close = 1. - smoothstep(12., 34., length(vViewPosition));
            // Seen exactly edge-on there is no slope to read, and no direction to make of it.
            vec3 tilted = abs(det) * hallN - g * close;
            float size = dot(tilted, tilted);
            if (size > 1e-22 && size < 1e6) hallN = tilted / sqrt(size);
            normal = normalize((viewMatrix * vec4(hallN, 0.)).xyz);
          }`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          // The reflections are the robot's; stone this far from it takes little of them.
          reflectedLight.indirectDiffuse *= .3; reflectedLight.indirectSpecular *= .12;
          reflectedLight.directDiffuse += received(vHall, hallN) * diffuseColor.rgb;`,
        );
    };
    material.customProgramCacheKey = () => `hall${cut}`;
    return material;
  };
  return { u, light };
}

/** One set of reflections that can be faded from `a` to `b`. */
export function fadeReflections(renderer, a, b) {
  const target = a.clone(),
    material = new THREE.ShaderMaterial({
      uniforms: { a: { value: a.texture }, b: { value: b.texture }, k: { value: 0 } },
      vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D a, b; uniform float k; varying vec2 q; void main(){ gl_FragColor = mix(texture2D(a, q), texture2D(b, q), k); }',
      depthTest: false,
      depthWrite: false,
    }),
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material),
    eye = new THREE.Camera();
  sheet.frustumCulled = false;
  let shown = -1;
  return {
    texture: target.texture,
    set(k) {
      if (Math.abs(k - shown) < 0.004) return;
      shown = k;
      material.uniforms.k.value = k;
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(sheet, eye);
      renderer.setRenderTarget(was);
    },
    dispose() {
      for (const t of [a, b, target, material, sheet.geometry]) t.dispose();
    },
  };
}
