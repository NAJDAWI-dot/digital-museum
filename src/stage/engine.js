// The 3D in the museum's own pages. One graphics context draws every exhibit in
// turn and copies each picture onto that exhibit's own canvas, so the page can
// hold as many as it likes. Only what is on screen is drawn, and the resolution
// drops by itself on machines that can't keep up.
import * as THREE from 'three';
import { studio } from '../film/studio';
import { loadModel, loadRobot } from '../film/robot';
import { photoAt } from '../lib/assets';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let shared;
export const engine = () => (shared ??= createEngine());

function createEngine() {
  const lite = matchMedia('(pointer: coarse), (max-width: 820px)').matches;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setScissorTest(true);
  const buffer = renderer.domElement;
  const environment = studio(renderer).texture;
  const views = new Set();
  let sharp = Math.min(devicePixelRatio, lite ? 1.5 : 1.75),
    raf = 0,
    last = 0,
    slow = 0,
    frames = 0,
    lost = false;

  // ---------- things exhibits share ----------
  const once = (make) => {
    let made;
    return () => (made ??= make().catch((e) => ((made = undefined), Promise.reject(e))));
  };
  // There is one robot; each exhibit borrows it for the moment it is drawn.
  const keep = (o) => (o.traverse((m) => (m.userData.shared = true)), o);
  const robot = once(async () => {
    const bot = await loadRobot();
    keep(bot.root);
    return bot;
  });
  const vaccine = once(async () => {
    const blue = new THREE.MeshStandardMaterial({ color: 0x1f56c4, roughness: 0.42 });
    const black = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
    const box = new THREE.Group();
    box.add(...(await loadModel('film/vaccine.glb', undefined, (n) => (n === 'v0' ? blue : black))));
    const at = new THREE.Box3().setFromObject(box),
      mid = at.getCenter(new THREE.Vector3());
    box.children.forEach((m) => m.position.sub(new THREE.Vector3(mid.x, at.min.y, mid.z)));
    const holder = new THREE.Group();
    holder.add(box);
    box.scale.setScalar(2.2 / Math.max(at.max.x - at.min.x, at.max.z - at.min.z));
    return keep(holder);
  });
  const pictures = new Map();
  // A print in the scene needs far less than the photo it was made from.
  function picture(src, most = lite ? 384 : 640) {
    const key = `${src}@${most}`;
    if (!pictures.has(key))
      pictures.set(
        key,
        (async () => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = photoAt(src, most);
          await img.decode();
          const k = Math.min(1, most / Math.max(img.width, img.height)),
            c = document.createElement('canvas');
          c.width = Math.round(img.width * k);
          c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          return t;
        })(),
      );
    return pictures.get(key);
  }
  // Large prints are only worth keeping while someone is looking at them.
  function forget(src, most) {
    const key = `${src}@${most}`;
    pictures.get(key)?.then((t) => t.dispose(), () => {});
    pictures.delete(key);
  }
  const kit = { lite, calm, robot, vaccine, picture, forget };

  // ---------- drawing ----------
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  function hitTest(v) {
    if (!v.scene?.targets?.length) return null;
    ray.setFromCamera(point.set(v.pointer.x, v.pointer.y), v.scene.camera);
    const hit = ray.intersectObjects(v.scene.targets, true)[0];
    if (v.scene.pick) return hit ? v.scene.pick(hit) : null;
    let o = hit?.object;
    while (o && o.userData.pick === undefined) o = o.parent;
    return o ? o.userData.pick : null;
  }

  function draw(v, dt, now) {
    const r = v.canvas.getBoundingClientRect();
    if (!r.width || r.bottom < -40 || r.top > innerHeight + 40) return;
    // Photographs only need drawing while something is happening to them.
    if (v.scene.rest?.(r, v.pointer, now)) return;
    // The backdrop is soft and dim, so it can be drawn coarser, and less often
    // while the page stands still.
    if (v.on.backdrop) {
      const still = v.scrolled === scrollY && now - v.drawn < 0.045;
      if (still) return;
      dt = clamp(now - (v.drawn ?? now), 0.001, 0.1);
      Object.assign(v, { scrolled: scrollY, drawn: now });
    }
    const fine = sharp * (v.on.backdrop ? 0.62 : 1),
      // A frame that leans changes its outline but not its size.
      w = Math.max(2, Math.round((v.on.surface ? v.canvas.offsetWidth : r.width) * fine)),
      h = Math.max(2, Math.round((v.on.surface ? v.canvas.offsetHeight : r.height) * fine));
    if (v.canvas.width !== w || v.canvas.height !== h) Object.assign(v.canvas, { width: w, height: h });
    if (buffer.width < w || buffer.height < h) renderer.setSize(Math.max(buffer.width, w), Math.max(buffer.height, h), false);

    const s = v.state;
    Object.assign(s, { w: r.width, h: r.height, aspect: r.width / r.height, dt, t: calm ? 0 : now });
    // 0 as its top edge enters the screen, 1 as its bottom edge leaves.
    s.seen = calm ? 0.5 : clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
    // 0 until its top edge leaves the screen, 1 once all of it has.
    s.past = calm ? 0 : clamp(-r.top / r.height, 0, 1);
    const near = v.pointer.inside && !calm ? 1 : 0,
      soft = 1 - Math.exp(-dt * 6);
    s.px += (v.pointer.x * near - s.px) * soft;
    s.py += (v.pointer.y * near - s.py) * soft;
    if (!v.drag) {
      s.turn += v.spin * dt;
      v.spin *= Math.exp(-dt * 3.2);
    }
    s.held = Boolean(v.drag);

    const { scene, camera } = v.scene;
    camera.aspect = s.aspect;
    v.scene.pose(s, v.pointer);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.toneMappingExposure = v.scene.exposure ?? 1.05;
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, w, h);
    renderer.render(scene, camera);
    v.paint.globalCompositeOperation = 'copy';
    v.paint.drawImage(buffer, 0, buffer.height - h, w, h, 0, 0, w, h);
    if (!v.shown) {
      v.shown = true;
      v.on.ready?.();
    }
    if (v.pointer.moved && !v.on.backdrop) {
      v.pointer.moved = false;
      v.canvas.style.cursor = hitTest(v) !== null ? 'pointer' : v.on.drag ? 'grab' : '';
    }
  }

  const giveUpBackdrop = (live) => {
    const v = live.find((l) => l.on.backdrop);
    if (!v) return;
    v.failed = true;
    v.on.fail?.();
  };

  // What the visitor can see: the photo viewer covers an open exhibit, which
  // covers the museum, the rooms opened over the page cover both, and the film
  // covers everything.
  const front = () =>
    document.hidden || document.querySelector('.site-wrapper[inert]')
      ? null
      : (document.querySelector('.gallery-wall') ?? document.querySelector('.over') ?? document.querySelector('.exhibit-room') ?? document);
  let seen = null;
  function frame(ms) {
    raf = 0;
    const live = [...views].filter((v) => v.near && v.scene && !v.failed);
    if (!live.length || lost) return;
    raf = requestAnimationFrame(frame);
    const gap = (ms - last) / 1000;
    last = ms;
    if (frames++ % 4 === 0) seen = front();
    if (!seen) return;
    if (frames > 30 && gap > 0.034 && gap < 0.5) {
      if (++slow > 40) {
        slow = 0;
        // Still too much at the lowest setting: give up the backdrop first.
        if (sharp <= 0.6) giveUpBackdrop(live);
        sharp = Math.max(0.6, sharp * 0.8);
      }
    } else slow = Math.max(0, slow - 1);
    const dt = clamp(gap || 0.016, 0.001, 0.1);
    for (const v of live) {
      if (!seen.contains(v.canvas)) continue;
      try {
        draw(v, dt, ms / 1000);
      } catch (error) {
        v.failed = true;
        console.warn('A 3D exhibit stopped:', error);
        v.on.fail?.();
      }
    }
  }
  const wake = () => {
    if (!raf) {
      frames = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  buffer.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
  });
  buffer.addEventListener('webglcontextrestored', () => {
    lost = false;
    wake();
  });

  // Builds a little ahead of the visitor, one exhibit at a time.
  let queue = Promise.resolve();
  function build(v) {
    if (v.asked) return;
    v.asked = true;
    // The photo viewer was asked for just now: it doesn't wait in line.
    const turn = v.on.now ? Promise.resolve() : queue;
    const built = turn.then(async () => {
      if (!views.has(v)) return;
      try {
        const scene = await v.make({ ...kit, hung: v.hung });
        scene.scene.environment ??= environment;
        renderer.compile(scene.scene, scene.camera);
        v.scene = scene;
        wake();
      } catch (error) {
        v.failed = true;
        console.warn('A 3D exhibit could not be built:', error);
        v.on.fail?.();
      }
    });
    if (!v.on.now) queue = built;
  }
  const watch = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target.stageView;
        if (!v) continue;
        v.near = e.isIntersecting;
        if (v.near) build(v);
      }
      wake();
    },
    { rootMargin: '70% 0px' },
  );

  /**
   * Puts an exhibit on a canvas.
   * @param make  async (kit) => { scene, camera, pose(state, pointer), targets?, exposure?,
   *                rest?(rect, pointer, now): true when there is nothing to draw,
   *                pick?(hit): the id of what was tapped, if targets don't carry it, dispose?() }
   * @param on    { ready, fail, pick(id), drag: may be turned by hand ('free': tilted too),
   *                backdrop: fills the window behind the page,
   *                surface: selector of the element around the canvas that feels
   *                the pointer for it, now: build at once }
   * @returns     { state, remove }
   */
  function add(canvas, make, on = {}) {
    const v = {
      canvas,
      make,
      on,
      hung: performance.now(),
      paint: canvas.getContext('2d'),
      state: { px: 0, py: 0, turn: 0, tilt: 0, seen: 0, held: false },
      pointer: { x: 0, y: 0, inside: false, moved: false },
      spin: 0,
      drag: null,
    };
    canvas.stageView = v;
    views.add(v);
    watch.observe(canvas);
    const off = new AbortController();
    // Nothing can touch the backdrop, but it still leans with the pointer.
    const skin = on.backdrop ? window : on.surface ? canvas.closest(on.surface) : canvas;
    const listen = (type, fn) => skin.addEventListener(type, fn, { signal: off.signal, passive: true });
    const handle = {
      state: v.state,
      remove() {
        off.abort();
        watch.unobserve(canvas);
        views.delete(v);
        v.scene?.dispose?.();
        v.scene?.scene.traverse((o) => {
          if (o.isMesh && !o.userData.shared) o.geometry.dispose();
        });
      },
    };
    const aim = (e) => {
      const r = canvas.getBoundingClientRect();
      v.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      v.pointer.y = 1 - ((e.clientY - r.top) / r.height) * 2;
      return r;
    };
    listen('pointermove', (e) => {
      const r = aim(e);
      Object.assign(v.pointer, { inside: e.pointerType === 'mouse', moved: true });
      if (!v.drag) return;
      const step = (e.clientX - v.drag.x) / r.width,
        gap = Math.max(8, e.timeStamp - v.drag.at) / 1000;
      v.drag.far += Math.hypot(e.clientX - v.drag.x, e.clientY - v.drag.y);
      if (on.drag === 'free') v.state.tilt = clamp(v.state.tilt + (e.clientY - v.drag.y) / r.height, -0.5, 0.5);
      Object.assign(v.drag, { x: e.clientX, y: e.clientY, at: e.timeStamp });
      if (on.drag) {
        v.state.turn += step;
        v.spin = v.spin * 0.6 + clamp(step / gap, -1.6, 1.6) * 0.4;
      }
    });
    if (on.backdrop) return handle;
    listen('pointerleave', () => (v.pointer.inside = false));
    if (on.surface) {
      listen('pointerdown', (e) => {
        aim(e);
        Object.assign(v.pointer, { inside: true, moved: true });
      });
      return handle;
    }
    listen('pointerdown', (e) => {
      if (e.button) return;
      aim(e);
      v.drag = { x: e.clientX, y: e.clientY, at: e.timeStamp, far: 0 };
      v.spin = 0;
      if (on.drag) canvas.setPointerCapture(e.pointerId);
    });
    listen('pointerup', (e) => {
      const drag = v.drag;
      v.drag = null;
      if (!drag) return;
      if (e.timeStamp - drag.at > 90) v.spin = 0;
      if (drag.far < 6 && on.pick) {
        aim(e);
        const id = hitTest(v);
        if (id !== null) on.pick(id);
      }
    });
    listen('pointercancel', () => (v.drag = null));
    return handle;
  }
  return { add, kit };
}
