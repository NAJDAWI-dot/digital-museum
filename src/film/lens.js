// What a camera does to the light that reaches it. The scene is drawn in high
// range with its depth; then corners and contacts darken (ambient occlusion),
// what is out of focus or moving past smears the way it does on film, bright
// things bloom, and the result is developed like a print.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { AIR } from './air';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const screen = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform vec2 clip;
  uniform mat4 unproject;
  // Distance along the view, from what the depth buffer holds.
  float away(vec2 uv) { float d = texture2D(tDepth, uv).r; return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }
  vec3 seenAt(vec2 uv) { vec4 v = unproject * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return v.xyz / v.w; }
  float grit(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

const shade = (fragmentShader, uniforms, more) =>
  new THREE.ShaderMaterial({ vertexShader: screen, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });

export function createLens(renderer, scene, camera, { lite }) {
  const film = (extra) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...extra }),
    raw = film({ samples: lite ? 2 : 4 }),
    sharp = lite ? null : film({ depthBuffer: false }),
    dim = lite ? null : new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  if (!lite) raw.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.65, 1.5),
    quad = new FullScreenQuad();

  const depth = { tDepth: { value: raw.depthTexture }, clip: { value: new THREE.Vector2() }, unproject: { value: camera.projectionMatrixInverse } };
  const corners = shade(
    /* glsl */ `varying vec2 vUv; uniform vec2 texel; uniform float reach; ${DEPTH}
    void main() {
      vec3 p = seenAt(vUv);
      if (-p.z > 60.) { gl_FragColor = vec4(1.); return; }
      // The surface's direction, from whichever neighbours lie on the same surface.
      vec3 r = seenAt(vUv + vec2(texel.x, 0.)) - p, l = p - seenAt(vUv - vec2(texel.x, 0.)),
        u = seenAt(vUv + vec2(0., texel.y)) - p, d = p - seenAt(vUv - vec2(0., texel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      // Sixteen directions in a 4 by 4 tile, which the next pass averages away.
      vec2 tile = mod(floor(gl_FragCoord.xy), 4.);
      float turn = mod(tile.x * 5. + tile.y * 7. + tile.x * tile.y * 2., 16.) / 16. * 6.2832, dark = 0.;
      float wide = min(reach / -p.z, .18);
      for (int i = 0; i < 14; i++) {
        float k = (float(i) + .5) / 14., a = turn + float(i) * 2.39996;
        vec2 at = vUv + vec2(cos(a), sin(a)) * k * wide * vec2(texel.x / texel.y, 1.);
        vec3 v = seenAt(at) - p;
        float dd = dot(v, v);
        dark += max(dot(v, n) - .012 * -p.z * .2, 0.) / (dd + .02) * smoothstep(1.6, .2, sqrt(dd));
      }
      gl_FragColor = vec4(vec3(clamp(1. - dark * .17, 0., 1.)), 1.);
    }`,
    { ...depth, texel: { value: new THREE.Vector2() }, reach: { value: 1 } },
  );

  const TAPS = 26;
  const glass = shade(
    /* glsl */ `varying vec2 vUv; uniform sampler2D tDiffuse, tDark; uniform vec2 size, darkSize; ${DEPTH}
    uniform float focus, aperture, shutter, most;
    uniform mat4 toWorld, before;
    uniform vec4 body[2]; uniform vec3 moved[2]; // things that move on their own: middle and radius, and how far since last frame
    float blur(float z) { return min(aperture * abs(1. - focus / z) * size.y, most); }
    // Light from one point; a surface with no direction gives no number, so skip it.
    vec4 seen(vec2 uv) { vec3 c = texture2D(tDiffuse, uv).rgb; float ok = c.r >= 0. && c.g >= 0. && c.b >= 0. ? 1. : 0.; return ok > 0. ? vec4(min(c, vec3(14.)), 1.) : vec4(0.); }
    void main() {
      float z = away(vUv), c = blur(z);
      // How far this point has slid across the picture while the shutter was open.
      vec3 w = (toWorld * vec4(seenAt(vUv), 1.)).xyz;
      for (int i = 0; i < 2; i++) if (body[i].w > 0. && distance(w, body[i].xyz) < body[i].w && w.y > .43) w -= moved[i];
      vec4 q = before * vec4(w, 1.);
      vec2 slid = (vUv - (q.xy / q.w * .5 + .5)) * shutter;
      slid *= min(1., .03 / (length(slid) + 1e-5));

      vec4 sum = seen(vUv);
      if (sum.a < 1.) c = max(c, 3.);
      if (c > .7 || length(slid * size) > .8) {
        float a = grit(gl_FragCoord.xy), turn = a * 6.2832;
        for (int i = 0; i < ${TAPS}; i++) {
          float k = (float(i) + a) / float(${TAPS}), r = sqrt(k), g = turn + float(i) * 2.39996;
          vec2 along = slid * (fract(float(i) * .61803 + a) - .5);
          // Reach as far as the widest blur nearby; count only light that really spreads this far.
          float far = max(c, 1.) * r;
          vec2 at = vUv + vec2(cos(g), sin(g)) * far / size + along;
          float zs = away(at), cs = zs > z + .05 * z ? min(blur(zs), c) : blur(zs), ok = smoothstep(far - 1.5, far + .5, cs + .6);
          sum += seen(at) * ok;
        }
      }
      vec3 color = sum.rgb / max(sum.a, .001);
      // Four looks at the occlusion average its grain away.
      vec2 t = darkSize, mid = floor(vUv / t + .5) * t; float ao = 0.;
      for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) ao += texture2D(tDark, mid + (vec2(x, y) * 2. - 1.) * t).r;
      ao *= .25;
      // Lamps and screens are light, not lit: nothing darkens them.
      float lamp = smoothstep(.55, 1.4, max(color.r, max(color.g, color.b)));
      gl_FragColor = vec4(color * mix(ao, 1., lamp), 1.);
    }`,
    {
      ...depth,
      tDiffuse: { value: raw.texture },
      tDark: { value: dim?.texture },
      size: { value: new THREE.Vector2() },
      darkSize: { value: new THREE.Vector2() },
      focus: { value: 6 },
      aperture: { value: 0 },
      shutter: { value: 0 },
      most: { value: 9 },
      toWorld: { value: camera.matrixWorld },
      before: { value: new THREE.Matrix4() },
      body: { value: [new THREE.Vector4(), new THREE.Vector4()] },
      moved: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    },
  );

  const print = shade(
    /* glsl */ `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float time, ratio; ${DEPTH}
    void main() {
      vec2 o = vUv - .5;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c *= mix(1., .62, smoothstep(.16, .62, dot(o, o) * mix(1., ratio, .35)));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // The print: deeper blacks, a little more colour, fine grain in the mid-tones.
      vec3 p = gl_FragColor.rgb;
      p = mix(p, p * p * (3. - 2. * p), .55);
      float l = dot(p, vec3(.2126, .7152, .0722));
      p = max(mix(vec3(l), p, 1.24), 0.);
      p += (grit(gl_FragCoord.xy + fract(time * 7.13) * 91.) - .5) * .03 * (1. - abs(l * 2. - 1.) * .6);
      gl_FragColor = vec4(p, 1.);
    }`,
    { ...depth, tDiffuse: { value: raw.texture }, time: { value: 0 }, ratio: { value: 1.7 } },
    { toneMapped: true },
  );

  const now = new THREE.Matrix4();
  let fine = !lite,
    first = true;
  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  };
  let air = [];
  return {
    bloom,
    /** Uniforms of what floats in the air, which need the depth and the focus. */
    air(...looks) {
      air = looks;
    },
    get fine() {
      return fine;
    },
    set fine(v) {
      fine = v && !lite;
    },
    size(w, h, dpr) {
      const W = Math.max(2, Math.round(w * dpr)),
        H = Math.max(2, Math.round(h * dpr));
      raw.setSize(W, H);
      bloom.setSize(W, H);
      print.uniforms.ratio.value = W / H;
      if (lite) return;
      sharp.setSize(W, H);
      dim.setSize(W >> 1, H >> 1);
      corners.uniforms.texel.value.set(2 / W, 2 / H);
      glass.uniforms.size.value.set(W, H);
      glass.uniforms.darkSize.value.set(1 / (W >> 1), 1 / (H >> 1));
      glass.uniforms.most.value = H * 0.013;
    },
    /**
     * @param focus    distance the lens is focused at
     * @param aperture how wide it is open (0: everything sharp)
     * @param dt       seconds since the last frame; cut: the picture jumped
     * @param bodies   [{ at, radius, moved }] things that move by themselves
     */
    render({ time, focus, aperture, dt, cut, bodies }) {
      for (const u of air) {
        u.tDepth.value = fine ? raw.depthTexture : null;
        u.solid.value = fine ? 1 : 0;
        u.clip.value.set(camera.near, camera.far);
        u.focus.value = focus;
        u.aperture.value = aperture;
      }
      if (fine) camera.layers.set(0);
      else camera.layers.enable(AIR);
      renderer.setRenderTarget(raw);
      renderer.clear();
      renderer.render(scene, camera);
      let from = raw;
      if (fine) {
        const u = glass.uniforms;
        depth.clip.value.set(camera.near, camera.far);
        corners.uniforms.reach.value = 0.75 * camera.projectionMatrix.elements[5];
        now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        if (first || cut) u.before.value.copy(now);
        u.focus.value = focus;
        u.aperture.value = aperture;
        // A shutter open for a 48th of a second, whatever the frame rate.
        u.shutter.value = cut ? 0 : Math.min(1, 1 / 48 / dt);
        bodies.forEach((b, i) => {
          u.body.value[i].set(b.at.x, b.at.y, b.at.z, b.radius);
          u.moved.value[i].copy(b.moved);
        });
        pass(corners, dim);
        pass(glass, sharp);
        u.before.value.copy(now);
        first = false;
        from = sharp;
        // A background, even black, would wipe the picture first.
        const { autoClear, shadowMap } = renderer,
          { background } = scene;
        scene.background = null;
        renderer.autoClear = shadowMap.autoUpdate = false;
        camera.layers.set(AIR);
        renderer.setRenderTarget(sharp);
        renderer.render(scene, camera);
        camera.layers.set(0);
        renderer.autoClear = autoClear;
        shadowMap.autoUpdate = true;
        scene.background = background;
      } else first = true;
      if (bloom.enabled) bloom.render(renderer, null, from, dt, false);
      print.uniforms.tDiffuse.value = from.texture;
      print.uniforms.time.value = time;
      pass(print, null);
    },
    dispose() {
      for (const t of [raw, raw.depthTexture, sharp, dim, corners, glass, print, bloom, quad]) t?.dispose();
    },
  };
}
