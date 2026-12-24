// The opening film. Scroll position is the playhead: every frame is a pure
// function of it, so visitors can scrub backwards and forwards or let it play.
// This module owns the 3D picture and the playhead; MuseumFilm.jsx owns the
// markup, which is found through its data-film attributes.
import * as THREE from 'three';
import { loadModel, loadRobot, buildRival } from './robot';
import { RIG, studio } from './studio';
import { createLens } from './lens';
import { fadeReflections } from './light';
import { beamOf, dustIn, sparksFrom } from './air';
import { buildHall, glowTex } from './hall';
import {
  HEADING, RING, SCENES, SECONDS, VACCINE,
  cameraAt, matchTime, rivalAt, robotAt, screenSpan, sinceMatch, standAt, stillsFor, toFilm, toScroll,
} from './cut'; // prettier-ignore

const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const ease = (t) => t * t * (3 - 2 * t);
const fade = (p, a, b, w = 0.009) => ss(p, a, a + w) * (1 - ss(p, b - w, b));
const LEFT_TAGS = ['blade', 'brain', 'line'],
  LOW_TAGS = ['blade', 'motors']; // where each part's label hangs

/**
 * @param root    the .film scroller
 * @param show    { frames, screens, prints } to hang in the museum
 * @param calm    hold still frames instead of moving the camera
 * @param rtl     captions sit on the right, so subjects move left
 * @param light   start with the lighter picture
 * @param on      { progress(0..1), playing(bool), frame({ p, whir, skid, apart, camera, calm }) for the soundtrack }
 * @returns       { start, play, pause, toggle, seek, hold, light, destroy }; hold freezes the picture
 */
export async function createFilm({ root, show, calm, rtl, light = false, signal, on }) {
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
    // Highlights roll off to white slowly, as film does, and keep their colour.
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.35;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const rigged = studio(renderer, RIG);
    scene.environment = rigged.texture;

    // No picture needs more than this on the walls of the film.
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
      loadRobot(files, { worn: true }),
      loadModel('film/vaccine.glb', files, (n) => (n === 'v0' ? shellBlue : fanBlack)),
      faces,
    ]);
    signal.throwIfAborted();
    const hall = buildHall(scene, picture, lite, box, show);
    const actor = new THREE.Group();
    actor.add(bot.root);
    actor.position.y = RING.h;
    actor.rotation.order = 'YXZ';
    scene.add(actor);
    const rival = buildRival();
    rival.rotation.order = 'YXZ';
    scene.add(rival);
    matchTime('hit'); // work the match out before the curtain lifts

    // The stand that lifts the robot off its wheels, out of the ring's centre.
    const stand = new THREE.Group(),
      steel = new THREE.MeshStandardMaterial({ color: 0xa9adb3, metalness: 1, roughness: 0.32 }),
      black = new THREE.MeshStandardMaterial({ color: 0x17171a, metalness: 0.5, roughness: 0.5 }),
      column = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 40), steel),
      sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 1, 40), black),
      plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.07, 48), black);
    for (const o of [column, sleeve, plate]) {
      o.castShadow = o.receiveShadow = true;
      stand.add(o);
    }
    scene.add(stand);

    // Soft dark under each robot, where no light gets in.
    const under = [2.9, 2.5].map((w) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, w),
        new THREE.MeshBasicMaterial({ map: glowTex, color: 0, transparent: true, opacity: 0, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = RING.h + 0.008;
      scene.add(m);
      return m;
    });

    const spot = (c, x, y, z, angle, size, hung) => {
      const l = new THREE.SpotLight(c, 0, 60, angle, 0.7, 1.4);
      l.position.set(x, y, z);
      if (size) {
        l.castShadow = true;
        l.shadow.mapSize.set(size, size);
        l.shadow.bias = -0.0004;
        l.shadow.normalBias = 0.02;
        l.shadow.radius = 3; // these lamps have width, so shadows have soft edges
        l.shadow.camera.near = 3;
        l.shadow.camera.far = 24;
      }
      l.lens = hall.fixture(l.position, V(0, 0.6, 0), hung);
      scene.add(l, l.target);
      return l;
    };
    // One lamp above the ring, one on a pier behind it and one on a pier in front.
    const key = spot(0xfff3e4, 1.5, 13.5, 3, 0.27, lite ? 1024 : 2048, true),
      rim = spot(0xf2f4ff, -10.2, 6.4, -5, 0.3, lite ? 0 : 1024, false),
      warm = spot(0xffd9b0, 10.2, 5.4, 4, 0.34, lite ? 0 : 1024, false);
    const sky = new THREE.HemisphereLight(0xffe2b8, 0x3a2a1a, 0);
    scene.add(sky);

    const beam = beamOf(key);
    scene.add(beam.mesh);
    const dust = dustIn(key, lite ? 180 : 480);
    scene.add(dust.points);
    const sparks = sparksFrom(110);
    scene.add(sparks.lines);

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

    // Once the hall is lit, metal mirrors the hall itself: photograph it from the
    // ring with every lamp on, and fade to that as they come on.
    let mirrored;
    {
      const maker = new THREE.PMREMGenerator(renderer),
        hide = [actor, rival, stand, hall.mirror, beam.mesh, dust.points, sparks.lines, ...under],
        seen = hide.map((o) => o.visible);
      hide.forEach((o) => (o.visible = false));
      hall.light(9);
      sky.intensity = 0.5;
      const lit = maker.fromScene(scene, 0, 0.1, 120, { position: V(0, 1.4, 0) });
      hide.forEach((o, i) => (o.visible = seen[i]));
      hall.light(0);
      maker.dispose();
      mirrored = fadeReflections(renderer, rigged, lit);
      mirrored.set(0);
      scene.environment = mirrored.texture;
    }
    const lens = createLens(renderer, scene, camera, { lite });
    undo.push(() => {
      lens.dispose();
      mirrored.dispose();
      hall.mirror.dispose();
    });

    let W = 1,
      H = 1,
      slow = 0,
      dpr = Math.min(devicePixelRatio, lite ? 1.5 : 1.75);
    const size = () => {
      W = view.clientWidth;
      H = view.clientHeight;
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      lens.size(W, H, dpr);
      camera.aspect = W / H;
    };
    listen(window, 'resize', size);
    // The lighter picture, for machines that struggle: fewer pixels, and none
    // of the lens, the side lamps' shadows, the glow or the floor's reflection.
    const setLight = (less) => {
      dpr = less ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, lite ? 1.5 : 1.75);
      lens.fine = !less;
      hall.mirror.visible = lens.bloom.enabled = !less;
      for (const l of [rim, warm]) {
        l.shadow.intensity = less ? 0 : 1;
        l.userData.drawn = '';
      }
      slow = 0;
      size();
    };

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
      subject = V(0, 0, 0),
      ahead = V(0, 0, 0),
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
      // Blows travel through the floor to the camera, which rings and settles.
      const knock = [
        ['hit', 0.05],
        ['land', 0.03],
        ['rest', 0.022],
      ].reduce((sum, [event, hard]) => {
        const t = sinceMatch(event, p);
        return t < 0 || t > 1.2 ? sum : sum + hard * Math.exp(-6 * t) * Math.sin(t * 55);
      }, 0);
      if (!calm)
        camera.position.add(
          w3.set(
            Math.sin(time * 0.5) * 0.02 + knock * 0.5,
            Math.sin(time * 0.7) * 0.015 + knock,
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
        apart = ease(ss(p, 0.325, 0.37)) * (1 - ease(ss(p, 0.485, 0.508))),
        up = p < SCENES.fight[0] ? standAt(p) : 0;
      actor.position.set(r.x, RING.h + up, r.z);
      actor.rotation.set(r.tip * 1.8, r.turn, 0);
      bot.explode(apart);
      bot.roll(r.roll + r.spin, r.roll - r.spin);
      stand.visible = up > 0.002;
      if (stand.visible) {
        const top = RING.h + up + 0.05;
        plate.position.y = top - 0.035;
        column.scale.y = up + 0.1;
        column.position.y = top - column.scale.y / 2;
        sleeve.scale.y = Math.max(0.02, up * 0.5);
        sleeve.position.y = RING.h + sleeve.scale.y / 2;
      }
      under[0].position.set(r.x, RING.h + 0.008, r.z);
      under[0].rotation.z = r.turn;
      under[0].material.opacity = 0.8 / (1 + up * 6);
      rival.visible = under[1].visible = p > SCENES.fight[0] && p < 0.7;
      let o;
      if (rival.visible) {
        o = rivalAt(p);
        rival.position.set(o.x, o.y, o.z);
        rival.rotation.set(-o.tip, HEADING + Math.PI + o.yaw, 0);
        const low = p > matchTime('land');
        under[1].position.set(o.x, low ? 0.02 : RING.h + 0.008, o.z);
        under[1].rotation.z = HEADING;
        under[1].material.opacity = 0.75 * (1 - o.air * (1 - o.air) * 3) * (low ? 0.8 : 1);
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
        // The operator follows the match.
        drift = wide * ss(p, 0.585, 0.65) * 4.2 * Math.SQRT1_2;
      key.intensity = strike * lerp(125, 235, wide);
      key.angle = lerp(0.27, 0.42, wide);
      key.target.position.set(drift, 0, -drift);
      rim.target.position.set(drift, 0.6, -drift);
      warm.target.position.set(drift * 1.3, 0.6, -drift * 1.3);
      rim.intensity = strike * lerp(70, 40, house);
      warm.intensity = strike * lerp(42, 60, ss(p, 0.24, 0.34)) * (1 + wide * 0.8);
      for (const l of [key, rim, warm]) {
        l.target.updateMatrixWorld();
        const k = l === key ? 14 : 5;
        l.lens.setRGB(l.color.r * k * strike, l.color.g * k * strike, l.color.b * k * strike);
        // Shadows are redrawn only when a robot or the lamp has moved.
        if (!l.castShadow) continue;
        const now = [
          l.angle, drift, up, apart, r.x, r.z, r.turn, r.tip, r.roll, o?.x, o?.y, o?.tip, rival.visible,
        ].join(); // prettier-ignore
        l.shadow.autoUpdate = false;
        l.shadow.needsUpdate = !l.shadow.map || (l.shadow.intensity > 0 && now !== l.userData.drawn);
        l.userData.drawn = now;
      }
      mirrored.set(house);
      scene.environmentIntensity = lerp(0.04, 0.62, strike) + house * 0.5;
      sky.intensity = house * 0.4;
      beam.set(key, strike * (1 - wide * 0.65) * (1 - house * 0.45));
      dust.set(key, time, strike * (1 - house * 0.6), W * dpr, H * dpr);
      sparks.set(calm ? -1 : sinceMatch('hit', p), robotAt(matchTime('hit')));
      hall.foot.color.setRGB(1.5 * strike, 1 * strike, 0.45 * strike);
      hall.mirror.material.uniforms.strength.value = lerp(0.7, 1, house);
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
      // Daylight at the end of the archive, for no longer than eyes need.
      reveal(flash, calm ? 0 : ss(p, 1.485, 1.4995) * (1 - ss(p, 1.5005, 1.512)));
      const rolling = ss(read, 1.515, 1.53) * (1 - ss(read, 1.66, 1.67));
      reveal(credits, rolling);
      if (rolling)
        roll.style.transform = `translateY(${lerp(H * 0.8, -roll.offsetHeight, clamp((read - 1.515) / 0.15, 0, 1)).toFixed(1)}px)`;
      reveal(end, ss(read, 1.668, 1.685));
      end.inert = read < 1.675;

      // What the lens is focused on, and how shallow its focus is.
      const [aperture, ...on3] =
        p < SCENES.orbit[1] ? [0.011, r.x, 1, r.z]
        : p < SCENES.wheels[1] ? [0.03, 1.1, 0.88, look[2]]
        : p < SCENES.parts[1] ? [0.012, 0, 1.6, 0.4]
        : p < SCENES.fight[1] ? [0.011, r.x + 0.8, 0.9, r.z - 0.8]
        : p < SCENES.hall[1] ? [lerp(0.016, 0.004, ss(p, 0.71, 0.78)), r.x, 1, r.z]
        : p < 0.96 ? [lerp(0.004, 0.02, ss(p, 0.88, 0.905)), VACCINE.x - 0.8, 2.6, VACCINE.z]
        : p < SCENES.screens[1] ? [0.01, ...look]
        : p < SCENES.archive[1] ? [0.01, camera.position.x, 2.4, camera.position.z - 9]
        : [0.012, 0, 1, 0]; // prettier-ignore
      camera.getWorldDirection(ahead);
      // Up close, on the side of the robot that faces the camera, not on its middle.
      const near = p < SCENES.orbit[1] ? 1 : 0;
      const focus = Math.max(1, subject.set(...on3).sub(camera.position).dot(ahead) - near);
      return { wheels: r.roll, spin: r.spin, apart, shot, focus, aperture: calm ? aperture * 0.7 : aperture };
    }

    // What moves by itself blurs by its own speed, not by the camera's.
    const bodies = [actor, rival].map((o) => ({ o, was: V(0, 0, 0), at: V(0, 0, 0), moved: V(0, 0, 0), radius: 2 })),
      eye = V(0, 0, 0);
    let shotWas;
    const draw = (seen, time, dt) => {
      const cutTo = seen.shot !== shotWas || eye.distanceTo(camera.position) > 1.6;
      for (const b of bodies) {
        b.at.copy(b.o.position).setY(b.o.position.y + 0.6);
        b.moved.copy(b.at).sub(b.was);
        b.was.copy(b.at);
        b.radius = b.o.visible ? 1.75 : 0;
      }
      eye.copy(camera.position);
      shotWas = seen.shot;
      lens.air(dust.look, sparks.look);
      lens.render({ time, focus: seen.focus, aperture: seen.aperture, dt, cut: cutTo || calm, bodies });
    };

    // ---------- playhead ----------
    const range = $('seek'),
      stills = stillsFor(screens, years.length);
    let p = 0,
      goal = 0,
      playhead = 0,
      playing = false,
      born = 0,
      last = 0,
      skid = 0,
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
      // If the device can't keep up, lower the resolution, then give up the lens
      // effects, then the floor reflections and the glow. Resizing blanks the canvas, so it comes before
      // the frame is drawn.
      if (++frames > 30 && dt > 0.03) {
        if (++slow > 45) {
          slow = 0;
          if (dpr > 1.05 || (dpr > 0.8 && !lens.fine)) {
            dpr = Math.max(0.75, dpr * 0.8);
            size();
          } else if (lens.fine) {
            lens.fine = false;
            // Not castShadow, which would rebuild every material at once.
            rim.shadow.intensity = warm.shadow.intensity = 0;
          }
          else hall.mirror.visible = lens.bloom.enabled = false;
        }
      } else slow = Math.max(0, slow - 1);
      const read = toFilm(goal);
      if (calm) p = toScroll(stills.reduce((a, b) => (Math.abs(b - read) < Math.abs(a - read) ? b : a)));
      else p += (goal - p) * (1 - Math.exp(-dt * 7));
      if (!playing || document.activeElement !== range) range.value = goal;
      const at = toFilm(p),
        turned = pose(at, calm ? read : at, now / 1000, (now - born) / 1000);
      draw(turned, now / 1000, dt);
      // Each side of the robot turns by the roll, plus or minus the spin.
      const spun = Math.abs(turned.spin - skid) / dt;
      on.frame({
        p: at,
        whir: calm ? 0 : Math.abs(turned.wheels - wheel) / dt + spun,
        skid: calm ? 0 : spun,
        apart: turned.apart,
        camera,
        calm,
      });
      wheel = turned.wheels;
      skid = turned.spin;
    }
    undo.push(() => cancelAnimationFrame(raf));

    setLight(light);
    draw(pose(0, 0, 0, 0), 0, 0.016); // compile the shaders before the curtain lifts
    return {
      destroy,
      seek,
      play,
      pause,
      hold: () => cancelAnimationFrame(raf),
      light: setLight,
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
