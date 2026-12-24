// Behaviour checks for the museum: the night gallery, exhibit rooms, the
// opening film (film-*), the 3D in the museum itself (stage-*), the tower
// behind the page (tower-*), the lift between rooms (lift*), the living photos
// (pictures-*) and the rooms over the page (drive*, bench*, quick*).
//
//   npm run build && npx vite preview --port 4173 --strictPort &
//   node scripts/night-check.mjs smoke nightwall …   (no names = every check)
//
// Playwright is not a dependency: it resolves from the global install, the
// same ad hoc approach as scripts/vr-capture.mjs. Prints PASS/FAIL per check
// and exits 1 when any fail. A page error during a check fails it.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DATA = await import('../src/data/projects.js');
const { INITIAL_PROJECTS } = DATA;

const BASE = process.env.NIGHT_URL || 'http://localhost:4173/digital-museum/';

const REPOS = [
  { name: 'sample-firmware', html_url: 'https://github.com/x/sample-firmware', description: 'Sample repo', language: 'C++', stargazers_count: 3, pushed_at: '2026-12-01T00:00:00Z', fork: false, archived: false },
  { name: 'sample-site', html_url: 'https://github.com/x/sample-site', description: 'Another sample', language: 'JavaScript', stargazers_count: 1, pushed_at: '2026-11-20T00:00:00Z', fork: false, archived: false },
];

class CheckFailed extends Error {}

function makeCtx(browser, errors) {
  const contexts = [];
  const ctx = {
    page: null,
    expect(cond, message) { if (!cond) throw new CheckFailed(message); },
    async open(lang = 'en', { mobile = false, reduced = false, hash = '', film = false, stage = false, prepare } = {}) {
      const context = await browser.newContext({
        // The film is drawn in software here, so its checks use a smaller window.
        viewport: mobile ? { width: 390, height: 844 } : film || stage ? { width: 960, height: 600 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: reduced ? 'reduce' : 'no-preference',
      });
      contexts.push(context);
      await context.addInitScript(l => { try { localStorage.setItem('museum_lang', l); } catch { /* ignore */ } }, lang);
      await context.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(REPOS) }));
      await context.route(/counterapi|goatcounter|supabase\.co|challenges\.cloudflare/, r => r.abort());
      // Every other check starts in the museum itself. Film checks pretend this
      // machine has a graphics card, because the film stays shut without one.
      if (film || stage) await context.addInitScript(() => {
        const get = WebGL2RenderingContext.prototype.getParameter;
        WebGL2RenderingContext.prototype.getParameter = function (name) { return name === 0x9246 ? 'Some graphics card' : get.call(this, name); };
      });
      if (!film) await context.addInitScript(() => { try { sessionStorage.setItem('museum_film_seen', '1'); } catch { /* ignore */ } });
      if (prepare) await prepare(context);
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(BASE + hash, { waitUntil: 'load' });
      await page.waitForSelector('.preloader', { state: 'detached', timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(300);
      ctx.page = page;
      return page;
    },
    async close() { for (const c of contexts.splice(0)) await c.close(); },
  };
  return ctx;
}

const CHECKS = {
  async smoke(ctx) {
    const page = await ctx.open('en');
    const title = await page.title();
    ctx.expect(title.includes('Hashem Najdawi'), `title was "${title}"`);
  },

  async nightwall(ctx) {
    const page = await ctx.open('en');
    ctx.expect(await page.locator('.night-wall').count() === 1, '.night-wall missing');
    for (const sel of ['.hero-particles', '.hero-orb', '.hero-blob']) {
      ctx.expect(await page.locator(sel).count() === 0, `${sel} still present`);
    }
    const light = () => page.locator('.night-wall').getAttribute('data-light');
    await page.waitForTimeout(400);
    ctx.expect(await light() === 'hero', `at top data-light was ${await light()}`);
    for (const [sel, want] of [['#gallery', 'warm'], ['#contact', 'dim']]) {
      await centre(page, sel);
      await page.waitForTimeout(600);
      ctx.expect(await light() === want, `at ${sel} data-light was ${await light()}, wanted ${want}`);
    }
  },

  async scroll(ctx) {
    const page = await ctx.open('en');
    for (const sel of ['[class*="morph-divider"]', '[class*="liquid"]', '[class*="exhibit-dolly"]', '[class*="exhibit-carousel"]']) {
      ctx.expect(await page.locator(sel).count() === 0, `${sel} still present`);
    }
    const rules = await page.locator('.room-rule').allTextContents();
    ctx.expect(rules.length === 3, `${rules.length} room rules`);
    ['Room I ', 'Room II ', 'Room III '].forEach((r, i) =>
      ctx.expect((rules[i] || '').includes(r.trim()) && (rules[i] || '').startsWith(r.trim()), `rule ${i} was "${rules[i]}"`));
    await page.locator('.navbar-link', { hasText: /gallery/i }).first().click();
    await page.waitForTimeout(2000);
    const top = await page.evaluate(() => document.querySelector('#gallery').getBoundingClientRect().top);
    ctx.expect(Math.abs(top) <= 120, `#gallery top was ${Math.round(top)}px from viewport top`);
  },

  async reduced(ctx) {
    const page = await ctx.open('en', { reduced: true });
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(500);
    const els = await page.evaluate(() => [...document.querySelectorAll('[data-lights-up]')].map(e => [e.className, getComputedStyle(e).opacity]));
    ctx.expect(els.length > 10, `only ${els.length} [data-lights-up] elements`);
    const dim = els.filter(([, o]) => o !== '1');
    ctx.expect(dim.length === 0, `${dim.length} not fully lit, e.g. ${JSON.stringify(dim[0])}`);
  },

  async cursor(ctx) {
    for (const [lang, word] of [['en', 'View'], ['ar', 'عرض']]) {
      const page = await ctx.open(lang);
      ctx.expect(await page.locator('.torch').count() === 1, `${lang}: .torch missing`);
      const hidden = await page.evaluate(() => {
        if (getComputedStyle(document.body).cursor === 'none') return 'body';
        const card = document.querySelector('.pcard');
        const el = [card, ...card.querySelectorAll('*')].find(e => getComputedStyle(e).cursor === 'none');
        return el ? el.className : null;
      });
      ctx.expect(!hidden, `${lang}: cursor none on ${hidden}`);
      const card = page.locator('.pcard').first();
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1200);
      await page.mouse.move(5, 5);
      await card.hover();
      await page.waitForTimeout(300);
      const label = page.locator('.torch-label');
      ctx.expect(await label.isVisible(), `${lang}: .torch-label not visible over a card`);
      const text = (await label.textContent()).trim();
      ctx.expect(text === word, `${lang}: label was "${text}", wanted "${word}"`);
    }
    const phone = await ctx.open('en', { mobile: true });
    ctx.expect(await phone.locator('.torch').count() === 0, 'phone: .torch rendered on touch');
  },

  async frames(ctx) {
    const page = await ctx.open('en');
    const cards = await page.evaluate(() => [...document.querySelectorAll('.pcard')].map(c => ({
      framed: !!c.querySelector('.frame img'),
      tilt: /rotateX/.test(c.style.transform || ''),
    })));
    ctx.expect(cards.length > 0, 'no .pcard');
    ctx.expect(cards.every(c => c.framed), `${cards.filter(c => !c.framed).length} cards without a framed cover`);
    ctx.expect(!cards.some(c => c.tilt), 'a card still tilts (rotateX)');
    ctx.expect(await page.locator('.vol-wall .frame').count() >= 1, 'no framed volunteering prints');
  },

  wall: ctx => wallCheck(ctx, 'en', 'ArrowRight'),
  'wall-rtl': ctx => wallCheck(ctx, 'ar', 'ArrowLeft'),

  async room(ctx) {
    const page = await ctx.open('en');
    const card = page.locator('#gallery .pcard').first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    const cardTitle = (await card.locator('.pcard-title').textContent()).trim();
    await card.click();
    const room = page.locator('.exhibit-room');
    await room.waitFor({ timeout: 3000 });
    const [w, iw] = await page.evaluate(() => [document.querySelector('.exhibit-room').getBoundingClientRect().width, window.innerWidth]);
    ctx.expect(Math.abs(w - iw) < 1, `room width ${w} vs viewport ${iw}`);
    const id = INITIAL_PROJECTS.find(p => p.title === cardTitle)?.id;
    ctx.expect(await page.evaluate(() => location.hash) === `#exhibit-${id}`, `hash was ${await page.evaluate(() => location.hash)}`);
    ctx.expect((await roomTitle(page)).includes(cardTitle), 'room title does not match the card');
    await page.goBack();
    await page.waitForTimeout(800);
    ctx.expect(await room.count() === 0, 'Back did not close the room');
  },

  async 'room-deeplink'(ctx) {
    const page = await ctx.open('en', { hash: '#exhibit-p1797112800000' });
    await page.locator('.exhibit-room').waitFor({ timeout: 3000 });
    const first = await roomTitle(page);
    ctx.expect(first.includes('MMRC 26'), `title was "${first}"`);
    await page.locator('.room-next').click();
    await page.waitForTimeout(500);
    const second = await roomTitle(page);
    ctx.expect(second && second !== first, `next did not change the title ("${second}")`);
    const hash = await page.evaluate(() => location.hash);
    const want = INITIAL_PROJECTS.find(p => second.includes(p.title))?.id;
    ctx.expect(hash === `#exhibit-${want}`, `hash after next was ${hash}`);
  },

  async 'room-escape'(ctx) {
    const page = await ctx.open('en', { hash: '#exhibit-p1797112800000' });
    const room = page.locator('.exhibit-room');
    await room.waitFor({ timeout: 3000 });
    const shot = page.locator('.room-shots .frame-open').first();
    await shot.scrollIntoViewIfNeeded();
    await shot.click();
    const wall = page.locator('.gallery-wall');
    await wall.waitFor({ timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    ctx.expect(await wall.count() === 0, 'first Escape did not close the wall');
    ctx.expect(await room.count() === 1, 'first Escape closed the room too');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    ctx.expect(await room.count() === 0, 'second Escape did not close the room');
  },

  async 'room-chat-escape'(ctx) {
    const page = await ctx.open('en', { hash: '#exhibit-p1797112800000' });
    const room = page.locator('.exhibit-room');
    await room.waitFor({ timeout: 3000 });
    await page.locator('.curator-fab').click();
    const chat = page.locator('.curator-panel');
    await chat.waitFor({ timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    ctx.expect(await chat.count() === 0, 'Escape did not close the curator chat');
    ctx.expect(await room.count() === 1, 'Escape closed the room instead of only the chat');
  },

  async 'room-badhash'(ctx) {
    const page = await ctx.open('en', { hash: '#exhibit-does-not-exist' });
    await page.waitForTimeout(800);
    ctx.expect(await page.locator('.exhibit-room').count() === 0, 'a room opened for an unknown id');
  },

  async 'room-all'(ctx) {
    for (const p of INITIAL_PROJECTS) {
      const page = await ctx.open('en', { hash: `#exhibit-${p.id}` });
      await page.locator('.exhibit-room').waitFor({ timeout: 3000 }).catch(() => {});
      const title = await roomTitle(page);
      ctx.expect(title && title.includes(p.title), `${p.id}: room title was "${title}"`);
      await ctx.close();
    }
  },

  async 'room-rtl'(ctx) {
    const page = await ctx.open('ar', { hash: '#exhibit-p1797112800000' });
    await page.locator('.exhibit-room').waitFor({ timeout: 3000 });
    const i = INITIAL_PROJECTS.findIndex(p => p.id === 'p1797112800000');
    const nextTitle = INITIAL_PROJECTS[(i + 1) % INITIAL_PROJECTS.length].title;
    await page.locator('.room-next').focus();
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(500);
    const title = await roomTitle(page);
    ctx.expect(title.includes(nextTitle), `ArrowLeft in Arabic went to "${title}", wanted "${nextTitle}"`);
  },

  async 'film-cut'(ctx) {
    const { toFilm, toScroll, END, SCENES } = await import('../src/film/cut.js');
    ctx.expect(toFilm(0) === 0 && Math.abs(toFilm(1) - END) < 1e-9, 'the film does not span the whole scroll');
    for (let q = 0; q <= 1; q += 0.01) ctx.expect(Math.abs(toScroll(toFilm(q)) - q) < 1e-9, `scroll ${q} does not map back to itself`);
    const spans = Object.values(SCENES);
    spans.forEach(([a, b], i) => ctx.expect(b > a && a === (i ? spans[i - 1][1] : 0), `scene ${i} leaves a gap or overlaps`));
  },

  // The match obeys its own physics: wheels turn as far as the robot travels,
  // nothing passes through the ring or the floor, and nothing jumps.
  async 'film-physics'(ctx) {
    const { RING, robotAt, rivalAt, standAt, matchTime } = await import('../src/film/cut.js');
    const { TYRE } = await import('../src/film/match.js');
    const order = ['hit', 'over', 'land', 'rest'].map(matchTime);
    ctx.expect(order.every((t, i) => t > (i ? order[i - 1] : 0.582) && t < 0.7), `the match does not play out in order: ${order.map(t => t.toFixed(3))}`);
    const step = 0.0002; // about 12 ms of film
    let a = robotAt(0.24), b = rivalAt(0.582);
    for (let p = 0.24 + step; p < 0.77; p += step) {
      const r = robotAt(p), at = p.toFixed(4);
      const cut = p >= 0.51 && p - step < 0.51; // the film cuts to the match here
      const went = Math.hypot(r.x - a.x, r.z - a.z), rolled = Math.abs(r.roll - a.roll) * TYRE;
      if (!cut) {
        ctx.expect(went < 0.08, `the robot jumps ${went.toFixed(2)} at ${at}`);
        if (standAt(p) < 0.05 || p >= 0.51) ctx.expect(rolled < went * 1.15 + 0.003 && (rolled > went * 0.9 - 0.003 || (p > matchTime('line') - 0.001 && p < 0.7)), `at ${at} the wheels roll ${rolled.toFixed(3)} while the robot moves ${went.toFixed(3)}`);
      }
      ctx.expect(Math.hypot(r.x, r.z) + 0.95 < RING.r, `the robot's front wheels leave the ring at ${at}`);
      a = r;
      if (p < 0.582 || p > 0.7) continue;
      const o = rivalAt(p);
      ctx.expect(Math.abs(o.y - b.y) < 0.08 && Math.abs(o.tip - b.tip) < 0.12, `the rival jumps at ${at}`);
      for (const z of [-0.6, 0.45]) {
        const low = o.y + 0.33 * Math.cos(o.tip) + z * Math.sin(o.tip) - 0.33;
        ctx.expect(low > -0.05, `a wheel of the rival is ${(-low).toFixed(2)} under the floor at ${at}`);
      }
      b = o;
    }
    ctx.expect(Math.hypot(b.x, b.z) > RING.r, 'the rival is still in the ring');
  },

  // Bright metal keeps its shape, and the picture is never lost in the dark.
  async 'film-light'(ctx) {
    const page = await openFilm(ctx, 'en');
    for (const [p, dark] of [[0.17, 0.03], [0.55, 0.02], [0.8, 0.06]]) {
      await seek(page, p);
      const shot = (await page.screenshot({ timeout: 25_000 })).toString('base64');
      const { burnt, mean } = await page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let burnt = 0, sum = 0;
        for (let i = 0; i < d.length; i += 4) { if (Math.min(d[i], d[i + 1], d[i + 2]) > 249) burnt++; sum += d[i] + d[i + 1] + d[i + 2]; }
        return { burnt: burnt / (d.length / 4), mean: sum / (d.length / 4) / 765 };
      }, shot);
      ctx.expect(burnt < 0.006, `${(burnt * 100).toFixed(1)}% of the picture is burnt out at ${p}`);
      ctx.expect(mean > dark, `the picture is nearly black at ${p} (${mean.toFixed(3)})`);
    }
  },

  // The white between the archive and the credits is only a blink.
  async 'film-flash'(ctx) {
    const page = await openFilm(ctx, 'en');
    for (const p of [1.48, 1.515]) {
      await seek(page, p);
      const white = await page.locator('.film-flash').evaluate(el => (getComputedStyle(el).visibility === 'hidden' ? 0 : Number(getComputedStyle(el).opacity)));
      ctx.expect(white < 0.05, `the screen is still white at ${p}`);
    }
  },

  // A first visit opens on the film; Skip lands in the museum, once per tab.
  async 'film-opens'(ctx) {
    const page = await openFilm(ctx, 'en');
    ctx.expect(await page.evaluate(() => document.querySelector('.site-wrapper').inert), 'the museum behind the film can still be tabbed to');
    ctx.expect(await page.locator('.film-play').textContent() === 'Pause', 'the film did not start by itself');
    const at = () => page.locator('.film-seek').inputValue().then(Number);
    const a = await at();
    await page.waitForTimeout(2500);
    ctx.expect(await at() > a, `the film did not move on (${a} then ${await at()})`);
    await page.locator('.film-skip').click();
    await page.locator('.film').waitFor({ state: 'detached', timeout: 5000 });
    await page.locator('.hero--revealed').waitFor({ timeout: 2000 });
    ctx.expect(!await page.evaluate(() => document.querySelector('.site-wrapper').inert), 'the museum stayed inert after Skip');
    await page.evaluate(() => window.__lenis.scrollTo(900, { immediate: true }));
    ctx.expect(await page.evaluate(() => scrollY) > 800, 'the museum does not scroll after Skip');
    await page.reload();
    await page.waitForSelector('.preloader', { state: 'detached', timeout: 15_000 });
    ctx.expect(await page.locator('.film').count() === 0, 'the film came back after a reload');
  },

  async 'film-takeover'(ctx) {
    const page = await openFilm(ctx, 'en');
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(800);
    ctx.expect(await page.locator('.film-play').textContent() === 'Play', 'scrolling did not pause the film');
    ctx.expect(await page.evaluate(() => scrollY) === 0, 'the museum scrolled behind the film');
    await page.keyboard.press('Escape');
    await page.locator('.film').waitFor({ state: 'detached', timeout: 5000 });
  },

  async 'film-end'(ctx) {
    const page = await openFilm(ctx, 'en');
    await seek(page, 1);
    const end = page.locator('.film-end');
    ctx.expect(Number(await end.evaluate(e => getComputedStyle(e).opacity)) > 0.95, 'the closing card is not showing at the end');
    ctx.expect(await end.locator('a[href^="mailto:"]').count() === 1, 'no email link on the closing card');
    const names = INITIAL_PROJECTS.flatMap(p => (p.collaborators || []).map(c => c.name.trim()));
    const credits = await page.locator('.film-credits').textContent();
    for (const n of names) ctx.expect(credits.includes(n), `${n} is missing from the credits`);
    await page.locator('.film-enter').click();
    await page.locator('.film').waitFor({ state: 'detached', timeout: 5000 });
  },

  async 'film-exhibit'(ctx) {
    const { SCENES } = await import('../src/film/cut.js');
    const page = await openFilm(ctx, 'en');
    const web = INITIAL_PROJECTS.find(p => p.category === 'Web Application');
    const [a, b] = SCENES.screens;
    await seek(page, a + (b - a) * 0.17);
    await page.locator('.film-say', { hasText: web.title.split(' - ')[0] }).locator('.film-open').click({ timeout: 5000 });
    await page.locator('.exhibit-room').waitFor({ timeout: 5000 });
    ctx.expect((await roomTitle(page)).includes(web.title), 'the film opened a different exhibit');
    await page.locator('.film').waitFor({ state: 'detached', timeout: 5000 });
    ctx.expect(await page.evaluate(() => document.querySelector('.exhibit-room').contains(document.activeElement)), 'the keyboard is not in the exhibit');
  },

  async 'film-replay'(ctx) {
    const page = await ctx.open('en');
    ctx.expect(await page.locator('.film').count() === 0, 'the film opened for a returning visitor');
    await page.locator('.hero-film').click();
    await page.locator('.film--ready').waitFor({ timeout: 25_000 });
    await page.keyboard.press('Escape');
    await page.locator('.film').waitFor({ state: 'detached', timeout: 5000 });
    const back = await page.waitForFunction(() => document.activeElement?.classList.contains('hero-film'), null, { timeout: 3000 }).catch(() => null);
    ctx.expect(back, 'focus did not return to the button');
  },

  // The HD button changes the picture at once and is remembered.
  async 'film-quality'(ctx) {
    const page = await openFilm(ctx, 'en');
    const width = () => page.locator('.film canvas').first().evaluate(el => el.width);
    const hd = page.locator('.film-hd');
    ctx.expect(await hd.getAttribute('aria-pressed') === 'true', 'the film does not start in high quality');
    await hd.click({ timeout: 25_000 });
    ctx.expect(await hd.getAttribute('aria-pressed') === 'false', 'the button did not switch');
    ctx.expect(await width() > 0, 'the picture is gone');
    ctx.expect(await page.evaluate(() => localStorage.getItem('museum_film_light')) !== null, 'the choice was not kept');
    await hd.click({ timeout: 25_000 });
    ctx.expect(await hd.getAttribute('aria-pressed') === 'true', 'the button did not switch back');
  },

  // Nobody is sent to the film who should not be.
  async 'film-stays-shut'(ctx) {
    const cases = {
      'reduced motion': { film: true, reduced: true },
      'an exhibit link': { film: true, hash: '#exhibit-p1797112800000' },
      'data saver': { film: true, prepare: c => c.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } })) },
      'no graphics card': { prepare: c => c.addInitScript(() => sessionStorage.removeItem('museum_film_seen')) },
    };
    for (const [name, options] of Object.entries(cases)) {
      const page = await ctx.open('en', options);
      ctx.expect(await page.locator('.film').count() === 0, `the film opened with ${name}`);
      ctx.expect(await page.locator('.hero--revealed').count() === 1, `the museum is not showing with ${name}`);
      await ctx.close();
    }
  },

  async 'film-broken'(ctx) {
    const page = await ctx.open('en', { film: true, prepare: c => c.route(/\.glb$/, r => r.fulfill({ status: 404, body: '' })) });
    await page.locator('.film').waitFor({ state: 'detached', timeout: 15_000 });
    ctx.expect(await page.locator('.hero--revealed').count() === 1, 'the museum did not open when the film failed to load');
  },

  async 'film-rtl'(ctx) {
    const page = await openFilm(ctx, 'ar', { mobile: true });
    ctx.expect((await page.locator('.film-title').textContent()).includes('هاشم'), 'the Arabic title is missing');
    ctx.expect((await page.locator('.film-skip').textContent()).trim() === 'تخطَّ', 'Skip is not in Arabic');
    const wide = await page.evaluate(() => document.querySelector('.film').scrollWidth - innerWidth);
    ctx.expect(wide <= 0, `the film is ${wide}px too wide on a phone`);
  },

  // Silent, and nothing downloaded, until the visitor asks for sound.
  async 'film-sound'(ctx) {
    const clips = [];
    const page = await openFilm(ctx, 'en', { prepare: c => {
      c.on('response', r => { if (/film\/sound\/.*\.mp3/.test(r.url())) clips.push(r.status()); });
      return c.addInitScript(() => {
        const Real = window.AudioContext;
        window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__audio = this; } };
      });
    } });
    ctx.expect(clips.length === 0 && !await page.evaluate(() => window.__audio), 'sound was loaded before anyone asked for it');
    // Drawn in software, the film gives a click only about one frame a second.
    await page.locator('.film-sound').click({ timeout: 30_000 });
    await page.waitForFunction(() => window.__audio?.state === 'running', null, { timeout: 20_000 });
    await page.waitForTimeout(2500);
    ctx.expect(clips.length >= 20 && clips.every(c => c < 400), `the recordings did not all load (${clips.join()})`);
    await seek(page, 0.6);
    await page.locator('.film-skip').click({ timeout: 30_000 });
    await page.waitForFunction(() => window.__audio.state === 'closed');
  },

  async 'film-calm'(ctx) {
    const page = await ctx.open('en', { reduced: true });
    await page.locator('.hero-film').click();
    await page.locator('.film--ready').waitFor({ timeout: 25_000 });
    ctx.expect(await page.locator('.film-play').count() === 0, 'a reduced-motion visitor is offered autoplay');
    ctx.expect(Number(await page.locator('.film-seek').inputValue()) === 0, 'the film moved by itself');
  },

  // Every 3D exhibit draws something, and none of them widens the page.
  async 'stage-draws'(ctx) {
    const page = await ctx.open('en', { stage: true });
    for (const sel of ['.hero-stage', '.room-door', '.showroom-stage']) await drawn(ctx, page, sel);
    ctx.expect(await page.locator('.hero-portrait-frame').count() === 0, 'the monogram is still there next to the robot');
    await noOverflow(ctx, page);
  },

  async 'stage-draws-more'(ctx) {
    const page = await ctx.open('en', { stage: true });
    for (const sel of ['.toolkit-bench', '.timeline-driver', '.vol-ring', '.contact-visual']) await drawn(ctx, page, sel);
  },

  // Step along the showroom, then walk into the exhibit in front.
  async 'stage-showroom'(ctx) {
    const page = await ctx.open('en', { stage: true });
    await drawn(ctx, page, '.showroom-stage');
    const title = page.locator('.showroom-title');
    const first = await title.textContent();
    await page.locator('.showroom-step').last().click();
    ctx.expect(await title.textContent() !== first, 'the next button did not move the showroom');
    await page.locator('.showroom-step').first().click();
    ctx.expect(await title.textContent() === first, 'the previous button did not move back');
    const box = await page.locator('.showroom-stage canvas').boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.2, y, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(4000); // let it come to rest; drawing is slow here
    const now = await title.textContent();
    ctx.expect(now !== first, 'dragging did not move the showroom');
    await page.mouse.click(box.x + box.width / 2, y);
    await page.locator('.exhibit-room').waitFor({ timeout: 5000 });
    ctx.expect((await page.locator('.exhibit-room').textContent()).includes(now), `clicking the middle exhibit did not open ${now}`);
  },

  // A photo in the ring opens the gallery wall.
  async 'stage-ring'(ctx) {
    const page = await ctx.open('en', { stage: true });
    await drawn(ctx, page, '.vol-ring');
    const box = await page.locator('.vol-ring').boundingBox();
    for (const x of [0.5, 0.42, 0.58, 0.35, 0.65]) {
      await page.mouse.click(box.x + box.width * x, box.y + box.height * 0.5);
      await page.waitForTimeout(400);
      if (await page.locator('.gallery-wall').count()) return;
    }
    ctx.expect(false, 'no photo in the ring could be opened');
  },

  // Without a graphics card, or with data saver on, the museum has no canvases.
  async 'stage-without'(ctx) {
    const plain = await ctx.open('en');
    ctx.expect(await plain.locator('.stage3d, .showroom, .room-door').count() === 0, '3D was offered without a graphics card');
    ctx.expect(await plain.locator('.hero-portrait-frame').count() === 1, 'the monogram is missing');
    ctx.expect(await plain.locator('.room-rule').count() === 3, 'the room rules are missing');
    const saver = await ctx.open('en', { stage: true, prepare: c => c.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } })) });
    ctx.expect(await saver.locator('.stage3d').count() === 0, '3D was offered to a visitor saving data');
  },

  // If the robot can't be downloaded, the rest of the museum still works.
  async 'stage-broken'(ctx) {
    const page = await ctx.open('en', { stage: true, prepare: c => c.route(/\.glb/, r => r.abort()) });
    await page.locator('.hero-stage canvas').waitFor({ state: 'detached', timeout: 20_000 });
    await drawn(ctx, page, '.contact-visual');
  },

  // Reduced motion: the exhibits are there, and hold still.
  async 'stage-calm'(ctx) {
    const page = await ctx.open('en', { stage: true, reduced: true });
    await drawn(ctx, page, '.contact-visual');
    const look = () => page.evaluate(() => document.querySelector('.contact-visual canvas').toDataURL());
    const a = await look();
    await page.waitForTimeout(1200);
    ctx.expect(await look() === a, 'the initials moved for a reduced-motion visitor');
  },

  async 'stage-phone'(ctx) {
    const page = await ctx.open('ar', { stage: true, mobile: true });
    for (const sel of ['.hero-stage', '.showroom-stage', '.toolkit-bench']) await drawn(ctx, page, sel);
    await noOverflow(ctx, page);
    ctx.expect((await page.locator('.showroom-open').textContent()).trim() === 'افتح هذا المعروض', 'the showroom is not in Arabic');
  },

  // The wall behind the page moves with the scroll, with 3D and without.
  async 'tower-moves'(ctx) {
    const page = await ctx.open('en', { stage: true });
    await page.locator('.night-tower.is-ready').waitFor({ timeout: 25_000 });
    await page.waitForTimeout(500);
    // Average brightness over a coarse grid, enough to tell two views apart.
    const look = () => page.evaluate(() => {
      const small = document.createElement('canvas');
      small.width = 24; small.height = 16;
      const g = small.getContext('2d');
      g.drawImage(document.querySelector('.night-tower'), 0, 0, 24, 16);
      return [...g.getImageData(0, 0, 24, 16).data].filter((_, i) => i % 4 === 0);
    });
    const a = await look();
    ctx.expect(a.some(v => v > 40), 'the tower is black');
    await page.evaluate(() => window.__lenis.scrollTo(700, { immediate: true }));
    await page.waitForTimeout(1500);
    const b = await look();
    const change = a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
    ctx.expect(change > 4, `the tower hardly moved (${change.toFixed(1)})`);
  },

  async 'tower-without'(ctx) {
    const place = p => p.evaluate(() => document.querySelector('.night-arches').style.transform);
    const page = await ctx.open('en');
    const a = await place(page);
    await page.evaluate(() => window.__lenis.scrollTo(700, { immediate: true }));
    await page.waitForTimeout(300);
    ctx.expect(await place(page) !== a, 'the drawn arches do not move with the page');
    const calm = await ctx.open('en', { reduced: true });
    await calm.evaluate(() => scrollTo(0, 700));
    await calm.waitForTimeout(300);
    ctx.expect(await place(calm) === '', 'the arches moved for a reduced-motion visitor');
  },

  async lift(ctx) {
    const page = await ctx.open('en');
    await page.waitForTimeout(1200);
    ctx.expect(await page.locator('.lift-stop').count() >= 6, 'rooms are missing from the lift');
    await page.locator('.lift-stop[href="#career"]').click();
    await page.waitForTimeout(3200);
    const top = await page.evaluate(() => document.querySelector('#career').getBoundingClientRect().top);
    ctx.expect(Math.abs(top - 72) < 60, `the lift stopped ${Math.round(top)}px from the top`);
    ctx.expect(await page.locator('.lift-stop[aria-current]').getAttribute('href') === '#career', 'the lift does not know where it is');
    await page.locator('.footer-ride').scrollIntoViewIfNeeded();
    await page.locator('.footer-ride').click();
    await page.waitForTimeout(3400);
    ctx.expect(await page.evaluate(() => scrollY) < 5, 'the ride back up did not reach the top');
  },

  async 'lift-phone'(ctx) {
    const page = await ctx.open('ar', { mobile: true });
    const dial = page.locator('.lift-dial');
    ctx.expect(!await dial.isVisible(), 'the dial covers the entrance');
    await page.evaluate(() => window.__lenis.scrollTo('#career', { immediate: true }));
    await page.waitForTimeout(900);
    await dial.click();
    await page.waitForTimeout(500);
    ctx.expect(await page.locator('.lift-stop[href="#gallery"]').isVisible(), 'the dial does not open the list of rooms');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    ctx.expect(!await page.locator('.lift-stop[href="#gallery"]').isVisible(), 'Escape does not close the list');
    await noOverflow(ctx, page);
  },

  // Every photo comes in sizes, and a card never fetches the full original.
  async 'pictures-light'(ctx) {
    const page = await ctx.open('en');
    await centre(page, '.pcard');
    await page.waitForTimeout(1500);
    const photos = await page.locator('.pcard .frame img').evaluateAll(els => els.map(el => ({ set: el.srcset, got: el.currentSrc })));
    ctx.expect(photos.length > 0, 'no photos on the cards');
    for (const { set, got } of photos) {
      ctx.expect(/light\/.+ \d+w/.test(set), `a photo has only one size: ${got}`);
      ctx.expect(!got || got.includes('/light/'), `a card fetched the original: ${got}`);
    }
  },

  // The match a visitor drives, played out without a picture.
  async 'drive-physics'(ctx) {
    const { newRound, wrap } = await import('../src/drive/physics.js');
    const play = (round, drive) => {
      const m = newRound(round);
      for (let t = 0; t < 60 && !(m.winner && m.over > 4); t += 1 / 60) {
        drive(m, t);
        m.step(1 / 60);
        ctx.expect(Number.isFinite(m.us.x + m.us.z + m.rival.x + m.rival.z), 'a robot is nowhere');
      }
      const fallen = m.winner && m[m.winner === 'us' ? 'rival' : 'us'].fall;
      ctx.expect(!m.winner || fallen?.landed, 'the loser never lands');
      return m.winner;
    };
    // Someone who simply turns towards the rival and pushes.
    const chase = m => {
      const off = wrap(Math.atan2(m.rival.x - m.us.x, m.rival.z - m.us.z) - m.us.turn);
      m.wish(Math.abs(off) < 0.9 ? 1 : 0.2, -off * 2);
    };
    for (const round of [0, 1, 2]) {
      let won = 0, lost = 0;
      for (let i = 0; i < 20; i++) {
        if (play(round, chase) === 'us') won++;
        if (play(round, () => {}) === 'rival') lost++;
      }
      ctx.expect(won >= 12, `round ${round + 1} is too hard: ${won} of 20 won`);
      ctx.expect(lost === 20, `round ${round + 1} is won by standing still`);
    }
    // Alone on the ring, the line sensors keep the robot in.
    for (const go of [1, -1]) for (let i = 0; i < 20; i++) {
      const m = newRound(0), bend = i / 10 - 1;
      for (let k = 0; k < 600; k++) {
        Object.assign(m.rival, { x: 0, z: 0, vx: 0, vz: 0 });
        m.wish(go, Math.sin(k / 60 * bend * 3) * Math.abs(bend));
        m.step(1 / 60);
        ctx.expect(!m.us.fall, 'the robot drove itself off the ring');
      }
    }
  },

  // From the hero into the ring: count, drive, and out again with Escape.
  async drive(ctx) {
    const page = await ctx.open('en', { stage: true });
    const door = page.locator('.hero .robot-door').first();
    await door.click();
    await page.locator('.drive-start').click({ timeout: 40_000 });
    ctx.expect(page.url().endsWith('#drive'), 'the ring has no address');
    await page.locator('.drive-view[data-phase="fight"]').waitFor({ timeout: 25_000 });
    const at = async () => (await page.locator('.drive-view').getAttribute('data-at')).split(/[ ,]/).map(Number);
    const before = await at(), scroll = await page.evaluate(() => window.scrollY);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(z => Number(document.querySelector('.drive-view').dataset.at.split(/[ ,]/)[1]) < z - 0.4, before[1], { timeout: 25_000 })
      .catch(() => ctx.expect(false, 'the robot does not drive forward'));
    await page.keyboard.up('KeyW');
    ctx.expect(await page.evaluate(() => window.scrollY) === scroll, 'the page behind moved');
    await page.keyboard.press('Escape');
    await page.locator('.drive').waitFor({ state: 'detached', timeout: 15_000 });
    await page.waitForFunction(() => !location.hash, null, { timeout: 5000 }).catch(() => ctx.expect(false, 'the address was not cleared'));
    ctx.expect(await door.evaluate(el => el === document.activeElement), 'focus did not return to the button');
  },

  async 'drive-thumb'(ctx) {
    const page = await ctx.open('ar', { stage: true, mobile: true, hash: '#drive' });
    await page.locator('.drive-start').click({ timeout: 40_000 });
    await page.locator('.drive-view[data-phase="fight"]').waitFor({ timeout: 25_000 });
    const z = Number((await page.locator('.drive-view').getAttribute('data-at')).split(/[ ,]/)[1]);
    await page.mouse.move(200, 600);
    await page.mouse.down();
    await page.mouse.move(200, 530);
    await page.waitForFunction(was => Number(document.querySelector('.drive-view').dataset.at.split(/[ ,]/)[1]) < was - 0.4, z, { timeout: 25_000 })
      .catch(() => ctx.expect(false, 'dragging a thumb up does not drive the robot'));
    ctx.expect(await page.locator('.drive-stick').evaluate(el => el.style.opacity) === '1', 'the stick does not show');
    await page.mouse.up();
  },

  // Without a graphics card: no way in from the page, and an honest word at
  // the address itself.
  async 'drive-without'(ctx) {
    const prepare = c => c.addInitScript(no3D);
    const page = await ctx.open('en', { hash: '#drive', prepare });
    await page.locator('.drive-card').waitFor();
    await page.waitForFunction(() => document.querySelector('.drive-card').textContent.includes("can't draw"), null, { timeout: 15_000 });
    await page.keyboard.press('Escape');
    await page.locator('.drive').waitFor({ state: 'detached' });
    ctx.expect(await page.locator('.robot-door').count() === 0, 'the page still offers to drive');
  },

  async bench(ctx) {
    const page = await ctx.open('en', { stage: true, hash: '#take-apart' });
    await page.locator('.bench .stage3d.is-ready').waitFor({ timeout: 30_000 });
    const parts = page.locator('.bench-parts button');
    ctx.expect(await parts.count() === 9, `${await parts.count()} parts instead of 9`);
    for (let i = 0; i < 9; i++) {
      await parts.nth(i).click();
      const text = await page.locator('.bench-card').innerText();
      ctx.expect(text.length > 60 && !text.includes('bench.parts'), `part ${i + 1} says "${text}"`);
    }
    // Tapping the robot itself chooses a part too.
    await parts.nth(8).click();
    await page.waitForTimeout(2500);
    const box = await page.locator('.bench-stage').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.locator('.bench-parts [aria-pressed="true"]').waitFor({ timeout: 8000 });
    await page.locator('.bench-slide input').fill('0');
    await page.keyboard.press('Escape');
    await page.locator('.bench').waitFor({ state: 'detached' });
  },

  async 'bench-without'(ctx) {
    const page = await ctx.open('ar', { mobile: true, hash: '#take-apart', prepare: c => c.addInitScript(no3D) });
    await page.locator('.bench-stage img').waitFor();
    await page.locator('.bench-parts button').first().click();
    await page.locator('.bench-card h3').waitFor();
    ctx.expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways');
  },

  // A link to the half minute skips the film; its projects open their exhibits.
  async quick(ctx) {
    const page = await ctx.open('en', { film: true, hash: '#30-seconds' });
    await page.locator('.quick-best li').first().waitFor();
    ctx.expect(await page.locator('.film').count() === 0, 'the film plays first');
    ctx.expect(await page.locator('.quick-best li').count() === 3, 'there are not three projects');
    const links = await page.locator('.quick-actions a').evaluateAll(els => els.map(el => el.getAttribute('href')));
    ctx.expect(links.length === 4 && links.every(h => /^(https:|mailto:)/.test(h)), `links: ${links}`);
    const title = await page.locator('.quick-text b').first().innerText();
    await page.locator('.quick-best button').first().click();
    await page.locator('.exhibit-room').waitFor();
    ctx.expect((await page.locator('.exhibit-room').innerText()).includes(title), 'the wrong exhibit opened');
    ctx.expect(await page.locator('.quick').count() === 0, 'the half minute stayed open');
  },

  async 'quick-back'(ctx) {
    const page = await ctx.open('ar', { mobile: true });
    await page.locator('.hero-quick').click();
    await page.locator('.quick-best li').first().waitFor();
    ctx.expect(await page.locator('.quick').evaluate(el => el.scrollWidth <= el.clientWidth), 'it scrolls sideways');
    await page.goBack();
    await page.locator('.quick').waitFor({ state: 'detached' });
  },

  // A real video shows in its exhibit only once there is one.
  async video(ctx) {
    const page = await ctx.open('en', { hash: '#exhibit-p1782930214093' });
    await page.locator('.exhibit-room').waitFor();
    ctx.expect(await page.locator('.room-video').count() === 0, 'an empty place for a video shows');
    ctx.expect(await page.locator('.exhibit-room .robot-door').count() > 0, 'the robot cannot be taken apart from its exhibit');
    const real = await ctx.open('en', { hash: '#exhibit-p1790362723639' });
    const clip = real.locator('.room-video video');
    await clip.waitFor();
    ctx.expect(await clip.evaluate(v => new Promise(r => { v.onloadedmetadata = () => r(v.duration > 5); v.onerror = () => r(false); v.preload = 'metadata'; v.load(); setTimeout(() => r(false), 8000); })) || !await real.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"')), 'the match does not load');
    const got = await real.request.get(await clip.evaluate(v => v.src));
    ctx.expect(got.ok() && got.headers()['content-type'] === 'video/mp4', 'the clip is not there');
    const withVideo = url => c => c.addInitScript(([draft]) => localStorage.setItem('arch_museum_projects_v2', draft), [draftWith(url)]);
    const tube = await ctx.open('en', { hash: '#exhibit-p1782930214093', prepare: withVideo('https://youtu.be/abcdefghijk') });
    await tube.route(/youtube/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
    ctx.expect(await tube.locator('.room-video iframe').count() === 0, 'YouTube loads before it is asked for');
    await tube.locator('.match-video--shut').click();
    ctx.expect((await tube.locator('.room-video iframe').getAttribute('src')).includes('/embed/abcdefghijk'), 'the wrong video');
    const file = await ctx.open('en', { hash: '#exhibit-p1782930214093', prepare: withVideo('videos/match.mp4') });
    ctx.expect((await file.locator('.room-video video').getAttribute('src')) === '/digital-museum/videos/match.mp4', 'the video file has the wrong address');
  },

  // Photos arrive under gold leaf and end as the plain, sharp <img>.
  async 'pictures-leaf'(ctx) {
    const page = await ctx.open('en', { stage: true, prepare: noteCovered });
    await page.waitForTimeout(1500);
    await centre(page, '#gallery .pcard .frame');
    await leafTurns(ctx, page, '#gallery .pcard .frame');
    await page.evaluate(() => { location.hash = 'exhibit-p1797112800000'; });
    await page.locator('.exhibit-room').waitFor();
    await leafTurns(ctx, page, '.room-cover');
  },

  async 'pictures-ripple'(ctx) {
    const page = await ctx.open('en', { stage: true, prepare: noteCovered });
    await page.waitForTimeout(1500);
    const sel = '#gallery .pcard .frame';
    await centre(page, sel);
    await leafTurns(ctx, page, sel);
    const box = await page.locator(sel).first().boundingBox();
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(box.x + box.width * (0.2 + i * 0.1), box.y + box.height * 0.5);
      await page.waitForTimeout(60);
    }
    await page.waitForFunction(q => document.querySelector(q).classList.contains('is-live'), sel, { timeout: 3000 })
      .catch(() => ctx.expect(false, 'the picture does not answer the pointer'));
    await page.waitForFunction(q => !document.querySelector(q).classList.contains('is-live'), sel, { timeout: 15_000 })
      .catch(() => ctx.expect(false, 'the picture never settles'));
  },

  async 'pictures-viewer'(ctx) {
    const page = await ctx.open('en', { stage: true });
    await page.waitForTimeout(1200);
    await centre(page, '.vol-wall .frame');
    await page.waitForTimeout(800);
    await page.locator('.vol-wall .frame-open').first().click();
    await page.locator('.gallery-wall-stage.is-ready').waitFor({ timeout: 12_000 });
    const look = () => page.evaluate(() => {
      const small = document.createElement('canvas');
      small.width = 24; small.height = 16;
      const g = small.getContext('2d');
      g.drawImage(document.querySelector('.gallery-wall-stage'), 0, 0, 24, 16);
      return [...g.getImageData(0, 0, 24, 16).data].filter((_, i) => i % 4 !== 3);
    });
    const far = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
    // Waits until two looks half a second apart agree: the tiles have landed.
    const settled = async () => {
      let was = await look();
      for (let i = 0; i < 24; i++) {
        await page.waitForTimeout(500);
        const is = await look();
        if (far(was, is) < 0.6) return is;
        was = is;
      }
      ctx.expect(false, 'the tiles never settle');
    };
    await page.waitForTimeout(1500);
    const one = await settled();
    // A drag to the left brings the next photo.
    await page.mouse.move(600, 280);
    await page.mouse.down();
    await page.mouse.move(420, 280, { steps: 5 });
    await page.mouse.up();
    ctx.expect(/^2 /.test(await page.locator('.gallery-wall-count').textContent()), 'dragging does not turn to the next photo');
    await page.waitForTimeout(1500);
    const two = await settled();
    ctx.expect(far(one, two) > 5, `the second photo looks like the first (${far(one, two).toFixed(1)})`);
    ctx.expect(await page.locator('.gallery-wall-photo.is-current img').getAttribute('alt'), 'the photo lost its description');
    await page.keyboard.press('Escape');
    await page.locator('.gallery-wall').waitFor({ state: 'detached', timeout: 5000 });
  },

  // Without a graphics card a drawn shutter opens over the photo instead; with
  // reduced motion, or a photo 3D may not touch, the photo is simply there.
  async 'pictures-plain'(ctx) {
    const page = await ctx.open('en');
    ctx.expect(await page.locator('canvas.frame-live').count() === 0, 'living pictures without a graphics card');
    const cut = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#gallery .pcard .frame-leaf')).getPropertyValue('--cut')));
    ctx.expect(await cut() < 1, 'the shutter is open before the picture arrives');
    await centre(page, '#gallery .pcard .frame');
    await page.waitForTimeout(400);
    ctx.expect(await cut() > 12, `the shutter does not open (${await cut()})`);

    const calm = await ctx.open('en', { stage: true, reduced: true });
    ctx.expect(await calm.locator('.frame-live, .frame-leaf').count() === 0, 'reduced motion still gets effects on photos');

    const other = await ctx.open('en', { stage: true, prepare: c => c.route(/photos\.test/, r => r.fulfill({
      status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="teal"/></svg>',
    })) });
    const sel = '#gallery .pcard .frame';
    await other.evaluate(q => { const img = document.querySelector(`${q} img`); img.loading = 'eager'; img.removeAttribute('srcset'); img.src = 'http://photos.test/a.svg'; }, sel);
    await other.waitForTimeout(1500);
    await centre(other, sel);
    await other.waitForFunction(q => {
      const f = document.querySelector(q);
      return !f.matches('.is-live, .is-covered') && !f.querySelector('canvas');
    }, sel, { timeout: 15_000 }).catch(() => ctx.expect(false, 'a photo from another site is stuck under its leaf'));
  },
};

// Scrolls to a 3D exhibit and waits until its canvas holds a picture.
async function drawn(ctx, page, sel) {
  await centre(page, sel);
  const canvas = page.locator(`canvas${sel}.is-ready, ${sel} canvas.is-ready`).first();
  await canvas.waitFor({ timeout: 25_000 }).catch(() => ctx.expect(false, `${sel} never drew`));
  await page.waitForTimeout(1200);
  const lit = await canvas.evaluate(el => {
    const { data } = el.getContext('2d').getImageData(0, 0, el.width, el.height);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i] + data[i + 1] + data[i + 2] > 120) n++;
    return n / (data.length / 4);
  });
  ctx.expect(lit > 0.01, `${sel} is empty (${(lit * 100).toFixed(2)}% lit)`);
}
async function noOverflow(ctx, page) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ctx.expect(wide <= 0, `the page is ${wide}px too wide`);
}

async function openFilm(ctx, lang, options = {}) {
  const page = await ctx.open(lang, { ...options, film: true });
  await page.locator('.film--ready').waitFor({ timeout: 25_000 });
  return page;
}

// Jumps the film to a moment (film time, see src/film/cut.js) and holds there.
async function seek(page, moment) {
  const { toScroll, END } = await import('../src/film/cut.js');
  const q = moment === 1 ? 1 : toScroll(Math.min(moment, END));
  await page.locator('.film-seek').evaluate((el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(q));
  await page.waitForTimeout(1500);
}

const roomTitle = async page => ((await page.locator('#exhibit-room-title').textContent({ timeout: 2000 }).catch(() => null)) || '').trim();

// Notes every frame that was under gold leaf at some moment.
const noteCovered = context => context.addInitScript(() => {
  new MutationObserver(list => {
    for (const { target } of list) if (target.classList?.contains('is-covered')) target.dataset.wasCovered = '1';
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
});

async function leafTurns(ctx, page, sel) {
  await page.waitForFunction(q => {
    const f = document.querySelector(q);
    return f.dataset.wasCovered && !f.matches('.is-live, .is-covered');
  }, sel, { timeout: 20_000 }).catch(() => {});
  const f = await page.evaluate(q => { const el = document.querySelector(q); return { was: el.dataset.wasCovered, now: el.className }; }, sel);
  ctx.expect(f.was, `${sel} never wore gold leaf`);
  ctx.expect(!/is-live|is-covered/.test(f.now), `${sel} never came out from under its leaf`);
}

async function wallCheck(ctx, lang, forwardKey) {
  const page = await ctx.open(lang);
  const opener = page.locator('.vol-wall .frame-open').first();
  await opener.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await opener.click();
  const wall = page.locator('.gallery-wall[role="dialog"]');
  await wall.waitFor({ timeout: 3000 });
  const count = () => page.locator('.gallery-wall-count').textContent();
  const first = await count();
  const m = first.match(/^1 \/ (\d+)$/);
  ctx.expect(m, `${lang}: counter was "${first}"`);
  await page.keyboard.press(forwardKey);
  await page.waitForTimeout(200);
  ctx.expect(await count() === `2 / ${m[1]}`, `${lang}: after ${forwardKey} counter was "${await count()}"`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  ctx.expect(await wall.count() === 0, `${lang}: wall still open after Escape`);
  const back = await page.evaluate(() => document.activeElement?.classList.contains('frame-open') && !!document.activeElement.closest('.vol-wall'));
  ctx.expect(back, `${lang}: focus did not return to the photo`);
}

// Runs in the page: a browser that can draw flat pictures but nothing in 3D.
function no3D() {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
}

// The museum's data with a video on the sumo robot, saved the way the editor
// saves a draft (src/context/MuseumContext.jsx).
function draftWith(video) {
  const { INITIAL_PROJECTS: p, INITIAL_TIMELINE: t, SITE_SETTINGS: s, INITIAL_TESTIMONIALS: te, INITIAL_VOLUNTEERING: v } = DATA;
  let h = 5381;
  for (const c of JSON.stringify({ p, t, s, te, v }).split('')) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
  return JSON.stringify({ baseSig: (h >>> 0).toString(36), projects: p.map(x => (x.id === 'p1782930214093' ? { ...x, video } : x)) });
}

// Puts the element's middle at the viewport's middle (or as close as the
// page allows), going around Lenis so the position is exact.
async function centre(page, sel) {
  await page.evaluate(s => {
    const el = document.querySelector(s);
    const r = el.getBoundingClientRect();
    const y = window.scrollY + r.top + Math.min(r.height, window.innerHeight) / 2 - window.innerHeight / 2;
    if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
  }, sel);
}

async function main() {
  const names = process.argv.slice(2);
  const run = names.length ? names : Object.keys(CHECKS);
  const browser = await chromium.launch();
  let failed = 0;
  for (const name of run) {
    const check = CHECKS[name];
    if (!check) { console.log(`FAIL ${name}: no such check`); failed++; continue; }
    const errors = [];
    const ctx = makeCtx(browser, errors);
    try {
      await check(ctx);
      if (errors.length) throw new CheckFailed(`page error: ${errors[0]}`);
      console.log(`PASS ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}: ${e instanceof CheckFailed ? e.message : e.stack || e}`);
    } finally {
      await ctx.close();
    }
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
}

main();
