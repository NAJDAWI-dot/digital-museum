// What a driven match looks like: the film's own hall, ring, robots and lens,
// with a camera that follows robot 311. ./physics.js decides what happens;
// this only shows it, and tells the page what it needs to know.
import * as THREE from 'three';
import { buildRival, loadRobot } from '../film/robot';
import { RIG, studio } from '../film/studio';
import { createLens } from '../film/lens';
import { fadeReflections } from '../film/light';
import { beamOf, dustIn, sparksFrom } from '../film/air';
import { buildHall, glowTex } from '../film/hall';
import { RING } from '../film/cut';
import { newRound, wrap } from './physics';

const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * @param host    element the picture goes in
 * @param frames  [{ src, title }] pictures for the walls
 * @param calm    no swooping camera, no shake
 * @param light   the lighter picture
 * @param rtl     the card sits on the right, so the robots move left
 * @param on      { progress(0..1), over(winner), lost(), tick({ us, rival }) } — tick a few times a second
 * @param sound   from createSound, or null
 * @returns       { ready(round, card), go(), rest(), wish(go, steer), destroy }
 */
export async function createArena({ host, frames, calm, light, rtl, signal, on, sound }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z),
    lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030302);
  scene.fog = new THREE.FogExp2(0x070503, 0.012);
  const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false }),
    canvas = renderer.domElement;
  host.append(canvas);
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
  const destroy = () => {
    while (undo.length) undo.pop()();
  };
  try {
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 160);
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.35;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const rigged = studio(renderer, RIG);
    scene.environment = rigged.texture;

    const picture = async (src, done) => {
      try {
        const t = await new THREE.TextureLoader().loadAsync(src);
        if (signal.aborted) return;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        done(t);
      } catch {
        /* a missing picture leaves its place on the wall empty */
      }
    };
    const files = new THREE.LoadingManager();
    files.onProgress = (_, n, of) => on.progress(n / of);
    const bot = await loadRobot(files, { worn: true });
    signal.throwIfAborted();
    const hall = buildHall(scene, picture, lite, null, { frames, screens: [], prints: [] });

    // Each robot stands in a holder that can be tipped any way.
    const holder = (o) => {
      const g = new THREE.Group();
      g.add(o);
      scene.add(g);
      return g;
    };
    const ours = holder(bot.root),
      rival = buildRival(),
      theirs = holder(rival);
    const under = [2.9, 2.6].map((w) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, w),
        new THREE.MeshBasicMaterial({ map: glowTex, color: 0, transparent: true, opacity: 0.8, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      scene.add(m);
      return m;
    });
    // Where the rival is, for when it is out of sight.
    const chevron = new THREE.Shape([[0, 0.3], [0.3, -0.16], [0, 0.02], [-0.3, -0.16]].map(([x, y]) => new THREE.Vector2(x, y))),
      pointer = new THREE.Mesh(
        new THREE.ShapeGeometry(chevron).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.5, 0.2), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      );
    scene.add(pointer);

    const spot = (c, power, x, y, z, angle, hung) => {
      const l = new THREE.SpotLight(c, power, 60, angle, 0.7, 1.4);
      l.position.set(x, y, z);
      l.target.position.set(0, 0, 0);
      const k = hung ? 14 : 5;
      hall.fixture(l.position, V(0, 0.6, 0), hung).setRGB(l.color.r * k, l.color.g * k, l.color.b * k);
      scene.add(l, l.target);
      return l;
    };
    const key = spot(0xfff3e4, 230, 1.5, 13.5, 3, 0.46, true);
    spot(0xf2f4ff, 60, -10.2, 6.4, -5, 0.5, false);
    spot(0xffd9b0, 80, 10.2, 5.4, 4, 0.5, false);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    key.shadow.camera.near = 3;
    key.shadow.camera.far = 24;
    scene.add(new THREE.HemisphereLight(0xffe2b8, 0x3a2a1a, 0.4));
    scene.environmentIntensity = 1;
    hall.light(9);
    hall.foot.color.setRGB(1.5, 1, 0.45);
    hall.vaccine(0, 0);
    hall.archive(0, 0, 0);
    hall.mirror.material.uniforms.strength.value = 0.9;

    const beam = beamOf(key),
      dust = dustIn(key, lite ? 120 : 320),
      sparks = sparksFrom(90);
    scene.add(beam.mesh, dust.points, sparks.lines);
    beam.set(key, 0.3);
    sparks.set(-1, { x: 0, z: 0 });

    // The metal mirrors the lit hall.
    let mirrored;
    {
      const maker = new THREE.PMREMGenerator(renderer),
        hide = [ours, theirs, hall.mirror, beam.mesh, dust.points, pointer, ...under];
      hide.forEach((o) => (o.visible = false));
      const lit = maker.fromScene(scene, 0, 0.1, 120, { position: V(0, 1.4, 0) });
      hide.forEach((o) => (o.visible = true));
      maker.dispose();
      mirrored = fadeReflections(renderer, rigged, lit);
      mirrored.set(1);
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
      dpr = Math.min(devicePixelRatio, light ? 1 : lite ? 1.5 : 1.75);
    if (light) {
      lens.fine = false;
      hall.mirror.visible = lens.bloom.enabled = false;
    }
    const size = () => {
      W = Math.max(1, host.clientWidth);
      H = Math.max(1, host.clientHeight);
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      lens.size(W, H, dpr);
      camera.aspect = W / H;
      // Tall screens see as much of the ring from side to side.
      camera.fov = clamp(46 * Math.max(1, 0.95 / camera.aspect), 46, 78);
      camera.updateProjectionMatrix();
    };
    const resized = new ResizeObserver(size);
    resized.observe(host);
    undo.push(() => resized.disconnect());
    size();
    const lost = () => on.lost();
    canvas.addEventListener('webglcontextlost', lost);
    undo.push(() => canvas.removeEventListener('webglcontextlost', lost));

    // ---------- the match ----------
    let round = newRound(0),
      running = false,
      told = true,
      heading = 0,
      waiting = true, // a card is up beside the picture
      aside = 1,
      since = 0, // since this round was set up
      blow = -1, // since the last hard blow
      shake = 0;
    const eye = V(0, 0, 0),
      look = V(0, 0, 0),
      want = V(0, 0, 0),
      aim = V(0, 0, 0),
      tilt = new THREE.Quaternion(),
      axis = V(0, 0, 0);

    const stand = (g, r, shade) => {
      g.quaternion.setFromAxisAngle(UP, r.turn);
      const f = r.fall;
      if (f) {
        axis.set(f.out[1], 0, -f.out[0]);
        g.quaternion.premultiply(tilt.setFromAxisAngle(axis, f.t));
        const s = Math.sin(f.t);
        g.position.set(r.x - f.out[0] * f.mid * s, f.y - f.mid * Math.cos(f.t), r.z - f.out[1] * f.mid * s);
      } else {
        axis.set(r.leanTo[1], 0, -r.leanTo[0]);
        g.quaternion.premultiply(tilt.setFromAxisAngle(axis, r.lean));
        g.position.set(r.x, RING.h + r.lean * 0.7, r.z);
      }
      const low = Math.hypot(r.x, r.z) > RING.r + 0.6;
      shade.position.set(r.x, low ? 0.02 : RING.h + 0.008, r.z);
      shade.rotation.z = r.turn;
      shade.material.opacity = f && !f.landed ? 0.35 : 0.8;
    };

    // Behind the robot and a little above, turning after it; once the round is
    // decided, slowly round whichever robot fell.
    function follow(dt, now) {
      const { us, rival: it, winner } = round,
        soft = (k) => 1 - Math.exp(-dt * k);
      heading += wrap(us.turn - heading) * soft(calm ? 2 : 2.8);
      const s = Math.sin(heading),
        c = Math.cos(heading),
        tall = W < H ? 1.12 : 1;
      if (winner && round.over > 0.35) {
        const loser = winner === 'us' ? it : us,
          a = Math.atan2(loser.x, loser.z) + 2.5 + (calm ? 0 : round.over * 0.12);
        want.set(clamp(loser.x + Math.sin(a) * 6.5 * tall, -9.6, 9.6), 3.2, loser.z + Math.cos(a) * 6.5 * tall);
        aim.set(loser.x * 0.92, 0.5, loser.z * 0.92);
      } else {
        want.set(clamp(us.x - s * 6.9 * tall, -9.6, 9.6), 5.9 * tall, us.z - c * 6.9 * tall);
        aim.set(lerp(us.x + s * 2.2, it.x, 0.22), 0.5, lerp(us.z + c * 2.2, it.z, 0.22));
      }
      // The round opens on a turn round the ring that ends behind the robot.
      const arrive = running || calm ? 1 : waiting ? 0.12 + 0.05 * Math.sin(since * 0.25) : ss(since, 0, 2.6);
      // Beside the card on wide screens, above it on tall ones.
      aside = calm ? Number(waiting) : lerp(aside, waiting ? 1 : 0, soft(4));
      const beside = W / H > 1.2;
      camera.setViewOffset(W, H, beside ? -W * 0.2 * aside * (rtl ? -1 : 1) : 0, beside ? 0 : H * 0.2 * aside, W, H);
      if (arrive < 1) {
        const a = heading + Math.PI + (1 - arrive) * (beside ? 1.5 : 0.8), // from the side, or down the ring on a tall screen
          far = lerp(beside ? 11.6 : 13.5, 6.9 * tall, arrive);
        want.set(clamp(us.x * arrive + Math.sin(a) * far, -9.6, 9.6), lerp(beside ? 4.4 : 7, 5.9 * tall, arrive), us.z * arrive + Math.cos(a) * far);
        eye.copy(want);
        look.copy(aim.multiplyScalar(arrive).setY(0.6));
      } else {
        eye.lerp(want, soft(winner ? 2 : 5));
        look.lerp(aim, soft(winner ? 3 : 7));
      }
      camera.position.copy(eye);
      if (!calm) {
        shake *= Math.exp(-dt * 6);
        camera.position.y += shake * Math.sin(now * 55);
        camera.position.x += shake * 0.5 * Math.sin(now * 47);
      }
      camera.lookAt(look);
      camera.updateMatrixWorld();
    }

    const bodies = [ours, theirs].map((o) => ({ o, was: V(0, 0, 0), at: V(0, 0, 0), moved: V(0, 0, 0), radius: 1.75 })),
      ahead = V(0, 0, 0),
      rolled = { us: 0, rival: 0 };
    let last = 0,
      slow = 0,
      count = 0,
      raf = 0,
      reported = 0,
      jumped = true;
    function frame(ms) {
      raf = requestAnimationFrame(frame);
      const dt = clamp((ms - last) / 1000 || 0.016, 0.001, 0.1),
        now = ms / 1000;
      last = ms;
      since += dt;
      // Can't keep up: fewer pixels first, then the lens, then the reflections.
      if (++count > 30 && dt > 0.03) {
        if (++slow > 40) {
          slow = 0;
          if (dpr > 1.05 || (dpr > 0.8 && !lens.fine)) {
            dpr = Math.max(0.75, dpr * 0.8);
            size();
          } else if (lens.fine) lens.fine = false;
          else hall.mirror.visible = lens.bloom.enabled = false;
        }
      } else slow = Math.max(0, slow - 1);

      const { us, rival: it } = round;
      if (running) {
        const heard = round.step(dt);
        if (heard.bump > 1.2) {
          const hard = Math.min(1, heard.bump / 7);
          if (hard > 0.35 && (blow < 0 || blow > 0.4)) {
            blow = 0;
            sparks.at = heard.at;
          }
          shake = Math.max(shake, 0.07 * hard);
          sound?.strike('blow', [heard.at?.x ?? us.x, 0.8, heard.at?.z ?? us.z], hard);
        }
        if (heard.land > 0.8) {
          const r = us.fall ? us : it,
            hard = Math.min(1, heard.land / 3);
          shake = Math.max(shake, 0.05 * hard);
          sound?.strike('land', [r.x, 0.2, r.z], hard);
        }
        if (round.winner && !told) {
          told = true;
          on.over(round.winner);
        }
      }
      if (blow >= 0) blow = blow > 1.2 ? -1 : blow + dt;
      stand(ours, us, under[0]);
      stand(theirs, it, under[1]);
      bot.roll(us.left, us.right);
      rival.userData.roll(it.left, it.right);
      follow(dt, now);

      const toward = Math.atan2(it.x - us.x, it.z - us.z),
        hidden = ss(Math.abs(wrap(toward - heading)), 0.55, 0.9);
      pointer.visible = running && !round.winner && hidden > 0.01;
      pointer.material.opacity = 0.85 * hidden;
      pointer.position.set(us.x + Math.sin(toward) * 2.1, RING.h + 0.03, us.z + Math.cos(toward) * 2.1);
      pointer.rotation.y = toward;
      bot.lensMaterial.emissiveIntensity = Math.abs(wrap(toward - us.turn)) < 0.6 ? 2.4 : 0.5; // it sees the rival

      dust.set(key, now, 0.7, W * dpr, H * dpr);
      if (sparks.at) {
        sparks.lines.rotation.y = us.turn + Math.PI / 4;
        sparks.set(calm ? -1 : blow, sparks.at);
        sparks.lines.position.set(sparks.at.x, 0.5, sparks.at.z);
      }
      for (const b of bodies) {
        b.at.copy(b.o.position).setY(b.o.position.y + 0.6);
        b.moved.copy(b.at).sub(b.was);
        b.was.copy(b.at);
      }
      camera.getWorldDirection(ahead);
      const focus = Math.max(1, want.set(us.x, 1, us.z).sub(camera.position).dot(ahead));
      lens.air(dust.look, sparks.look);
      lens.render({ time: now, focus, aperture: calm ? 0.002 : 0.004, dt, cut: jumped || calm, bodies });
      jumped = false;

      const whirl = (r, k) => {
        const v = Math.max(Math.abs(r.left - (rolled[`${k}l`] ?? 0)), Math.abs(r.right - (rolled[`${k}r`] ?? 0))) / dt;
        rolled[`${k}l`] = r.left;
        rolled[`${k}r`] = r.right;
        return Math.min(v, 30);
      };
      sound?.match({
        us: { at: [us.x, 1, us.z], speed: whirl(us, 'us'), skid: us.slip },
        rival: { at: [it.x, 1, it.z], speed: whirl(it, 'rival') },
        push: us.touch && us.go > 0 ? 1 : 0,
        camera,
      });
      if (now - reported > 0.2) {
        reported = now;
        on.tick(round);
      }
    }
    undo.push(() => cancelAnimationFrame(raf));
    raf = requestAnimationFrame(frame);

    return {
      destroy,
      /** Both robots on their marks. */
      ready(n, card = false) {
        waiting = card;
        round = newRound(n);
        running = false;
        told = false;
        since = 0;
        heading = round.us.turn;
        blow = -1;
        jumped = true;
      },
      /** A card comes up beside the picture. */
      rest() {
        waiting = true;
      },
      go() {
        running = true;
      },
      wish: (go, steer) => round.wish(go, steer),
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
