// Behaviour checks for the "gallery at night" redesign.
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
    async open(lang = 'en', { mobile = false, reduced = false, hash = '' } = {}) {
      const context = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: reduced ? 'reduce' : 'no-preference',
      });
      contexts.push(context);
      await context.addInitScript(l => { try { localStorage.setItem('museum_lang', l); } catch { /* ignore */ } }, lang);
      await context.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(REPOS) }));
      await context.route(/counterapi|goatcounter|supabase\.co|challenges\.cloudflare/, r => r.abort());
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(BASE + hash, { waitUntil: 'load' });
      await page.waitForSelector('.preloader', { state: 'detached', timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(300);
      ctx.page = page;
      return page;
    },
    async close() { for (const c of contexts) await c.close(); },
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
};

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
