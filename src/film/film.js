// The opening film. Scroll position is the playhead: every frame is a pure
// function of it, so visitors can scrub backwards and forwards or let it play.
// This module owns the 3D picture and the playhead; MuseumFilm.jsx owns the
// markup, which is found through its data-film attributes.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { loadModel, loadRobot, buildRival } from './robot';
import { buildHall, glowTex } from './hall';
import { HEADING, RING, SCENES, SECONDS, cameraAt, rivalAt, robotAt, screenSpan, stillsFor, toFilm, toScroll } from './cut';

const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const ease = (t) => t * t * (3 - 2 * t);
const fade = (p, a, b, w = 0.009) => ss(p, a, a + w) * (1 - ss(p, b - w, b));
const LEFT_TAGS = ['blade', 'brain'],
  LOW_TAGS = ['blade', 'motors']; // where each part's label hangs

/**
 * @param root    the .film scroller
 * @param show    { frames, screens, prints } to hang in the museum
 * @param calm    hold still frames instead of moving the camera
 * @param rtl     captions sit on the right, so subjects move left
 * @param on      { progress(0..1), playing(bool), frame({ p, dt, whir }) }
 * @returns       { start, play, pause, toggle, seek, hold, destroy }; hold freezes the picture
 */
export async function createFilm({ root, show, calm, rtl, signal, on }) {
  const $ = (name) => root.querySelector(`[data-film="${name}"]`),
    all = (name) => [...root.querySelectorAll(`[data-film="${name}"]`)];
  const V = (x, y, z) => new THREE.Vector3(x, y, z),
    lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
  const view = $('view'),
    scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030302);
  scene.fog = new THREE.FogExp2(0x070503, 0.012);
  // A canvas of its own: once a film is destroyed, its canvas can't be drawn on again.
  const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false }),
    canvas = renderer.domElement;
  $('stage').append(canvas);
  const undo = [
    () => {
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) {
          m?.map?.dispose();
          m?.dispose();
        }
      });
      scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  ];
  const listen = (el, type, fn, o) => {
    el.addEventListener(type, fn, o);
    undo.push(() => el.removeEventListener(type, fn, o));
  };
  const destroy = () => {
    while (undo.length) undo.pop()();
  };
  try {
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 160);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // Reflections for the metal: a black studio with a few long soft lights.
    {
      const s = new THREE.Scene(),
        l = (w, h, x, y, z, c, i) => {
          const o = new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }),
          );
          o.position.set(x, y, z);
          o.lookAt(0, 0, 0);
          s.add(o);
        };
      s.background = new THREE.Color(0x050403);
      l(5, 2, 0, 9, 1, 0xfff0d8, 9);
      l(1, 8, -8, 3, 3, 0xffe6cc, 4.5);
      l(1, 8, 8, 3, -4, 0xbfd4ff, 5);
      l(10, 0.5, 0, 3, 10, 0xffe0b0, 2.4);
      l(12, 3, 0, 4, -10, 0x9fb4d8, 0.9);
      l(3, 1.2, -6, 7, -6, 0xffe6c4, 4);
      const g = new THREE.PMREMGenerator(renderer);
      scene.environment = g.fromScene(s, 0.02).texture;
      g.dispose();
    }

    // Pictures come from the site's own files at full size; the film needs far less.
    const most = lite ? 768 : 1280;
    const picture = async (src, done) => {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = src;
        await img.decode();
        if (signal.aborted) return;
        const k = Math.min(1, most / Math.max(img.width, img.height)),
          c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        done(t);
      } catch {
        /* a missing picture leaves its place on the wall empty */
      }
    };

    const files = new THREE.LoadingManager();
    files.onProgress = (_, n, of) => on.progress(n / of);
    const shellBlue = new THREE.MeshStandardMaterial({ color: 0x1f56c4, roughness: 0.42 }),
      fanBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
    const faces = Promise.race([
      Promise.all(['500 80px "Cormorant Garamond"', '400 40px "DM Sans"'].map((font) => document.fonts.load(font))).catch(
        () => {},
      ),
      new Promise((r) => {
        setTimeout(r, 2500);
      }),
    ]);
    const [bot, box] = await Promise.all([
      loadRobot(files),
      loadModel('film/vaccine.glb', files, (n) => (n === 'v0' ? shellBlue : fanBlack)),
      faces,
    ]);
    signal.throwIfAborted();
    const hall = buildHall(scene, picture, lite, box, show);
    const actor = new THREE.Group();
    actor.add(bot.root);
    actor.position.y = RING.h;
    scene.add(actor);
    const rival = buildRival();
    scene.add(rival);

    const spot = (c, x, y, z, angle, size) => {
      const l = new THREE.SpotLight(c, 0, 60, angle, 0.55, 1.4);
      l.position.set(x, y, z);
      if (size) {
        l.castShadow = true;
        l.shadow.mapSize.set(size, size);
        l.shadow.bias = -0.0004;
        l.shadow.normalBias = 0.02;
        l.shadow.radius = 4;
        l.shadow.camera.near = 3;
        l.shadow.camera.far = 24;
      }
      scene.add(l, l.target);
      return l;
    };
    const key = spot(0xfff0dc, 1.5, 13.5, 3, 0.27, lite ? 1024 : 2048),
      rim = spot(0x9db8ff, -7, 5, -8, 0.5),
      warm = spot(0xffd9b0, 8, 3.2, 5, 0.5);
    const sky = new THREE.HemisphereLight(0xffe2b8, 0x1a120a, 0);
    scene.add(sky);
    const lampZ = lite ? [2, -26] : [16, -4, -24, -44],
      lamps = lampZ.map((z) => {
        const l = new THREE.PointLight(0xffd6a0, 0, 34, 1.5);
        l.position.set(0, 13, z);
        scene.add(l);
        return l;
      });

    // The visible beam, and dust drifting through it.
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 4.1, 13.4, 64, 1, true),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 0 } },
        vertexShader:
          'varying vec3 n; varying vec3 e; varying float h; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); h = uv.y; gl_Position = projectionMatrix * v; }',
        fragmentShader:
          'uniform float k; varying vec3 n; varying vec3 e; varying float h; void main(){ float f = pow(abs(dot(n,e)), 2.4) * smoothstep(0., .35, h) * mix(.35, 1., h); gl_FragColor = vec4(vec3(1.,.84,.6) * f * k * .16, 1.); }',
      }),
    );
    beam.position.set(0.8, 7, 1.6);
    beam.rotation.set(-0.12, 0, 0.06);
    scene.add(beam);
    const N = lite ? 260 : 700,
      home = new Float32Array(N * 3),
      dustGeo = new THREE.BufferGeometry();
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.283,
        r = Math.sqrt(Math.random()) * 5;
      home.set([Math.cos(a) * r, Math.random() * 9, Math.sin(a) * r], i * 3);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(home.slice(), 3));
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xffdca8,
        size: 0.05,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(dust);

    // Infrared sweep, only visible while the robot searches.
    const fan = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 40, -0.16, 0.32),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 0 } },
        vertexShader:
          'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader:
          'uniform float k; varying vec2 q; void main(){ float d = length(q) / 7.5; float a = 1. - abs(atan(q.y, q.x)) / .16; gl_FragColor = vec4(vec3(1.,.1,.05) * (1. - d) * a * k, 1.); }',
      }),
    );
    fan.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    fan.position.set(0, 0.94, 1.02);
    actor.add(fan);

    const composer = new EffectComposer(
        renderer,
        new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 }),
      ),
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 1.15);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    undo.push(() => {
      composer.dispose();
      bloom.dispose();
      hall.mirror.dispose();
    });

    let W = 1,
      H = 1,
      dpr = Math.min(devicePixelRatio, lite ? 1.5 : 1.75);
    const size = () => {
      W = view.clientWidth;
      H = view.clientHeight;
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      composer.setPixelRatio(dpr);
      composer.setSize(W, H);
      camera.aspect = W / H;
    };
    listen(window, 'resize', size);
    size();

    const reveal = (el, o) => {
      if (!el) return;
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    };
    const says = all('say').map((el) => ({ el, a: +el.dataset.from, b: +el.dataset.to })),
      tags = all('tag').map((el, i) => ({ el, key: el.dataset.part, from: 0.365 + i * 0.017 }));
    const years = all('year').map((el) => ({ el, a: +el.dataset.from, b: +el.dataset.to }));
    const title = $('title'),
      cue = $('cue'),
      end = $('end'),
      credits = $('credits'),
      roll = $('roll'),
      flash = $('flash');
    const side = rtl ? -1 : 1,
      w3 = V(0, 0, 0),
      screens = show.screens.length;

    // One frame. p is film time; read is where the credits are, which keeps
    // following the scroll even when the picture is held still.
    function pose(p, read, time, since) {
      const {
        shot,
        view: [pos, look, fov],
      } = cameraAt(p, { sizes: hall.sizes, tall: W < H });
      camera.position.set(...pos);
      // Tall screens step back so the whole robot stays in frame.
      if (W < H && p < SCENES.hall[0] && shot !== SCENES.title) {
        camera.position
          .sub(w3.set(...look))
          .multiplyScalar(shot === SCENES.wheels ? 1.1 : 1.4)
          .add(w3);
        camera.position.x = clamp(camera.position.x, -10.4, 10.4);
      }
      const hit = ss(p, 0.604, 0.606) * (1 - ss(p, 0.612, 0.632)); // impact shake
      if (!calm)
        camera.position.add(
          w3.set(
            Math.sin(time * 0.5) * 0.02 + Math.sin(p * 9000) * 0.05 * hit,
            Math.sin(time * 0.7) * 0.015 + Math.cos(p * 7000) * 0.05 * hit,
            0,
          ),
        );
      camera.lookAt(...look);
      // Keep the width of the shot on tall screens.
      const a = W / H;
      camera.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1, Math.min(2.1, 1.35 / a))),
      );
      // Slide the subject away from the captions: aside on wide screens, up on tall ones.
      const [s0, s1] = SCENES.screens,
        aside =
          fade(p, 0.138, 0.325, 0.02) +
          fade(p, 0.5101, 0.6999, 0.0001) +
          (screens ? 1.35 * fade(p, s0, s1 + 0.03, 0.03) : 0) +
          1.2 * ss(p, 1.5, 1.5001) +
          1.1 * fade(p, 0.895, 0.96, 0.015);
      camera.setViewOffset(
        W,
        H,
        a > 1.2 ? -W * 0.13 * aside * side : 0,
        a > 1.2 ? 0 : H * 0.07 * (aside + fade(p, 0, 0.13)),
        W,
        H,
      );
      camera.updateMatrixWorld();

      const r = robotAt(p),
        apart = ease(ss(p, 0.325, 0.37)) * (1 - ease(ss(p, 0.485, 0.508)));
      actor.position.set(r.x, RING.h + apart * 0.85, r.z);
      actor.rotation.y = r.turn;
      bot.explode(apart);
      const wheels = r.roll + (p < 0.32 ? ss(p, 0.235, 0.32) * 26 : 0);
      bot.roll(wheels + r.spin, wheels - r.spin);
      rival.visible = p > SCENES.fight[0] && p < 0.7;
      if (rival.visible) {
        const o = rivalAt(p);
        rival.position.set(o.x, RING.h + o.lift * 0.5 - o.fall ** 2 * 1.1, o.z);
        rival.rotation.set(0, HEADING + Math.PI, 0);
        rival.rotateX(-o.lift - o.fall * 1.5);
        rival.rotateZ(o.wobble + o.fall * 0.5);
      }

      // Light. The spotlight strikes a moment after the film opens.
      const strike =
        calm || p > 0.02
          ? 1
          : since < 0.7
            ? 0
            : since < 0.8
              ? 0.7
              : since < 0.92
                ? 0.08
                : since < 1
                  ? 0.5
                  : lerp(0.25, 1, ss(since, 1, 2.2));
      const wide = ss(p, 0.5, 0.515) * (1 - ss(p, 0.69, 0.7)),
        house = ss(p, 0.72, 0.8),
        drift = wide * ss(p, 0.58, 0.66) * 5 * Math.SQRT1_2,
        deep = ss(p, 1.3, 1.34) * (1 - ss(p, 1.499, 1.5));
      key.intensity = strike * lerp(105, 270, wide);
      key.angle = lerp(0.27, 0.46, wide);
      key.target.position.set(drift, 0, -drift);
      rim.intensity = strike * lerp(34, 26, house) * (1 - wide * 0.45);
      warm.intensity = strike * lerp(26, 48, ss(p, 0.24, 0.34));
      scene.environmentIntensity = lerp(0.04, 0.7, strike) + house * 0.1;
      sky.intensity = house * 0.55;
      lamps.forEach((l, i) => {
        l.intensity = 95 * ss(p, 0.735 + i * 0.014, 0.77 + i * 0.014);
      });
      // The last lamp leaves the hall to walk the archive with the camera.
      {
        const l = lamps.at(-1);
        if (deep) {
          l.position.set(0, 4.4, camera.position.z - 6);
          l.intensity = 26 * deep;
        } else l.position.set(0, 13, lampZ.at(-1));
      }
      beam.material.uniforms.k.value = strike * (1 - wide * 0.75) * (1 - house * 0.6);
      dust.material.opacity = 0.55 * strike * (1 - house * 0.7);
      hall.foot.color.setRGB(1.5 * strike, 1 * strike, 0.45 * strike);
      hall.mirror.material.uniforms.strength.value = lerp(0.5, 0.8, house);
      hall.vaccine(ss(p, 0.86, 0.9) * (1 - ss(p, 0.955, 0.975)) + ss(p, 1.5, 1.501), lerp(0.2, 1.15, ss(p, 0.885, 0.955)));
      hall.light(calm && p > 0.75 ? 9 : lerp(0, 9, ss(p, 0.715, 0.81)));
      hall.screen(
        ss(p, 0.93, 0.965) * (1 - ss(p, 1.499, 1.5)),
        p > s0 + 0.02 && p < s1 ? show.screens.findIndex((_, i) => p < screenSpan(i, screens)[1]) : -1,
      );
      hall.archive(
        p >= 1.5 ? 0 : ss(p, 0.97, 1.02) * lerp(0.45, 1, ss(p, s1 - 0.02, s1 + 0.02)),
        camera.position.z,
        p >= 1.5 ? 0 : ss(p, 1.44, 1.499),
      );
      const hunt = ss(p, 0.512, 0.52) * (1 - ss(p, 0.6, 0.606));
      fan.material.uniforms.k.value = hunt * (p > 0.563 ? 0.55 : 0.28);
      bot.lensMaterial.emissiveIntensity = p < 0.5 ? 0.25 + apart * 1.2 : 0.25 + hunt * 2.4;
      if (p < 1) {
        const d = dustGeo.attributes.position;
        for (let i = 0; i < N; i++) {
          const s = i * 1.7;
          d.array[i * 3] = home[i * 3] + Math.sin(time * 0.13 + s) * 0.5;
          d.array[i * 3 + 1] = (home[i * 3 + 1] + time * 0.035 * (1 + (i % 5) * 0.3)) % 9;
        }
        d.needsUpdate = true;
      }

      // Words.
      reveal(title, (calm ? 1 : ss(since, 1.5, 3.2)) * (1 - ss(p, 0.055, 0.105)));
      reveal(cue, (calm ? 1 : ss(since, 2.6, 3.6)) * (1 - ss(p, 0.01, 0.03)));
      says.forEach((c) => reveal(c.el, fade(p, c.a, c.b)));
      // Years grow as if the camera were flying through them.
      years.forEach((y) => {
        const k = fade(p, y.a, y.b, 0.006);
        reveal(y.el, k);
        if (k) y.el.style.transform = calm ? '' : `scale(${lerp(0.9, 1.12, (p - y.a) / (y.b - y.a)).toFixed(4)})`;
      });
      const narrow = W < 820;
      tags.forEach((g) => {
        const k = fade(p, g.from, narrow ? g.from + 0.017 : Math.min(0.49, g.from + 0.05), 0.006);
        if (k > 0) {
          bot.anchors[g.key].getWorldPosition(w3).project(camera);
          const c = g.el.classList;
          c.toggle('left', LEFT_TAGS.includes(g.key) && !narrow);
          c.toggle('low', narrow);
          c.toggle('down', LOW_TAGS.includes(g.key) && !narrow);
          g.el.style.transform = narrow
            ? ''
            : `translate(${((w3.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-w3.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
        }
        reveal(g.el, k);
      });
      view.style.setProperty(
        '--bar',
        ((1 - ss(p, 0.72, 0.78) + ss(p, 1.5, 1.501)) * (calm ? 1 : ss(since, 0.2, 1.2))).toFixed(3),
      );
      reveal(flash, calm ? 0 : ss(p, 1.475, 1.499) * (1 - ss(p, 1.502, 1.53)));
      const rolling = ss(read, 1.515, 1.53) * (1 - ss(read, 1.66, 1.67));
      reveal(credits, rolling);
      if (rolling)
        roll.style.transform = `translateY(${lerp(H * 0.8, -roll.offsetHeight, clamp((read - 1.515) / 0.15, 0, 1)).toFixed(1)}px)`;
      reveal(end, ss(read, 1.668, 1.685));
      end.inert = read < 1.675;
      return wheels;
    }

    // ---------- playhead ----------
    const range = $('seek'),
      stills = stillsFor(screens, years.length);
    let p = 0,
      goal = 0,
      playhead = 0,
      playing = false,
      born = 0,
      last = 0,
      slow = 0,
      frames = 0,
      wheel = 0,
      raf = 0;
    const length = () => Math.max(1, root.scrollHeight - root.clientHeight),
      go = (q) => {
        root.scrollTop = q * length();
      };
    const setPlaying = (v) => {
      if (v !== playing) {
        playing = v;
        on.playing(v);
      }
    };
    const seek = (q) => {
      go(q);
      p = goal = playhead = q;
    };
    const pause = () => setPlaying(false);
    const play = () => {
      if (goal > 0.985) {
        seek(0);
        born = performance.now();
      }
      setPlaying(true);
    };
    for (const type of ['wheel', 'touchmove']) listen(root, type, pause, { passive: true });
    listen(root, 'keydown', (e) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key) && e.target !== range) pause();
    });
    // Losing the graphics context mid-film would leave a black screen.
    listen(canvas, 'webglcontextlost', () => on.lost());

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = clamp((now - last) / 1000 || 0.016, 0.001, 0.1);
      last = now;
      if (playing) {
        playhead = Math.min(1, playhead + dt / SECONDS);
        goal = playhead;
        go(playhead);
        if (playhead >= 1) pause();
      } else playhead = goal = clamp(root.scrollTop / length(), 0, 1);
      // If the device can't keep up, lower the resolution, then drop the floor
      // reflections and the glow. Resizing blanks the canvas, so it comes before
      // the frame is drawn.
      if (++frames > 30 && dt > 0.03) {
        if (++slow > 45) {
          slow = 0;
          if (dpr > 0.8) {
            dpr = Math.max(0.75, dpr * 0.75);
            size();
          } else hall.mirror.visible = bloom.enabled = false;
        }
      } else slow = Math.max(0, slow - 1);
      const read = toFilm(goal);
      if (calm) p = toScroll(stills.reduce((a, b) => (Math.abs(b - read) < Math.abs(a - read) ? b : a)));
      else p += (goal - p) * (1 - Math.exp(-dt * 7));
      if (!playing || document.activeElement !== range) range.value = goal;
      const at = toFilm(p),
        turned = pose(at, calm ? read : at, now / 1000, (now - born) / 1000);
      composer.render();
      on.frame({ p: at, whir: calm ? 0 : Math.abs(turned - wheel) / dt });
      wheel = turned;
    }
    undo.push(() => cancelAnimationFrame(raf));

    pose(0, 0, 0, 0);
    composer.render(); // compile the shaders before the curtain lifts
    return {
      destroy,
      seek,
      play,
      pause,
      hold: () => cancelAnimationFrame(raf),
      toggle: () => (playing ? pause() : play()),
      start() {
        born = last = performance.now();
        raf = requestAnimationFrame(frame);
        if (!calm) play();
      },
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
