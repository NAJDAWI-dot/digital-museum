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
};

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
