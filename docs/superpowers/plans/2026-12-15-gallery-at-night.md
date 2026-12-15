# Gallery at Night Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the site's separate effects with one "gallery at night" idea: a lit night wall, sections that light up, a torch cursor, framed pictures with a gallery wall viewer, and full-screen exhibit rooms.

**Architecture:** Re-light in place. A few shared pieces (`NightWall`, `lightsUp` motion preset, `RoomRule`, `scrollToTarget`, `Frame`, `GalleryWall`, `useExhibitHash`) are introduced and the existing section components adopt them; removed effects are deleted outright.

**Tech Stack:** React 19, Vite 8, Framer Motion 12, Lenis, i18next (en + ar/RTL). Playwright (pre-installed globally, not a dependency) for checks.

**Spec:** `docs/superpowers/specs/2026-12-15-gallery-at-night-design.md`

## Global Constraints

- No new npm dependencies.
- No content or editor (`AdminPanel`, `src/data/projects.js`) changes.
- Every animation respects `prefers-reduced-motion` (Framer via `MotionConfig reducedMotion="user"`; CSS via `@media (prefers-reduced-motion: reduce)`).
- Body text contrast ≥ 4.5:1; touch targets ≥ 44px; visible focus states; dialogs keyboard-operable with focus returned on close.
- No per-frame JS for the background; no canvas loops; nothing new runs on touch devices that isn't needed.
- Every new visible string exists in both `src/i18n/en.json` and `src/i18n/ar.json`; layouts mirror under `dir="rtl"`.
- Each task ends with `npm run build` passing and `npx oxlint src` reporting no more warnings than before the task (baseline: 5).

## Review Focus

- **Reduced motion:** a reduced-motion visitor sees every section fully lit with no animation (pinned in Task 3: `reduced` check).
- **RTL stepping:** in Arabic, the next photo/exhibit is on the left, so ArrowLeft steps forward in the gallery wall and the room (pinned in Tasks 5 and 6: `wall-rtl`, `room-rtl`).
- **Bad deep link:** `#exhibit-does-not-exist` opens nothing and throws nothing (pinned in Task 6: `room-badhash`).
- **Exhibit with no screenshots:** the Hackerspace exhibit (`p1797113400000`, 0 screenshots) and every other exhibit open as rooms without page errors (pinned in Task 6: `room-all`).
- **Nested Escape:** Escape inside the gallery wall opened from a room closes only the wall; a second Escape closes the room (pinned in Task 6: `room-escape`).

---

### Task 1: Check harness

**Files:**
- Create: `scripts/night-check.mjs`

**Interfaces:**
- Produces: `node scripts/night-check.mjs <check...>` against a running `npx vite preview --port 4173` (base `/digital-museum/`). Each check is a named async function `(ctx) => void` registered in a `CHECKS` object; `ctx` gives `{ page, open(lang, {mobile, reduced}), expect(cond, message) }`. Prints `PASS <check>` / `FAIL <check>: <message>` and exits 1 if any fail. Page errors (`pageerror`) during a check fail it. Requests to `api.github.com` are stubbed with two sample repos; counter API failures are ignored.

- [ ] **Step 1:** Write the harness with one check, `smoke`: page loads, `document.title` contains "Hashem Najdawi", no page errors. Load Playwright with `createRequire(import.meta.url)('playwright')` (it resolves globally; same ad hoc approach as `scripts/vr-capture.mjs`). Language is set by `localStorage.museum_lang` in an init script; `mobile` uses a 390×844 context with `hasTouch: true, isMobile: true`; `reduced` uses `reducedMotion: 'reduce'`.
- [ ] **Step 2:** Run `npm run build && (npx vite preview --port 4173 --strictPort &) && node scripts/night-check.mjs smoke`. Expected: `PASS smoke`.
- [ ] **Step 3:** Commit `scripts/night-check.mjs` ("test: add gallery-at-night check harness").

### Task 2: Night wall

**Files:**
- Create: `src/components/NightWall.jsx`, `src/components/NightWall.css`
- Modify: `src/App.jsx` (mount `<NightWall />` first inside `.site-wrapper`), `src/components/Hero.jsx` + `Hero.css` (remove particle canvas, `.hero-bg` orbs/blobs/parallax and their CSS), section roots in `Hero`, `FeaturedBanner`, `Gallery`, `Toolkit`, `Workshop`, `Timeline`, `Volunteering`, `Testimonials`, `Contact`, `Guestbook` (add `data-light`)
- Test: `scripts/night-check.mjs`

**Interfaces:**
- Produces: `<div class="night-wall" data-light="hero|warm|soft|dim" aria-hidden="true">`, fixed, `z-index` below content. Sections carry `data-light`: hero → `hero`; featured, gallery → `warm`; toolkit, workshop, timeline (`#career`), volunteering → `soft`; testimonials, contact, guestbook → `dim`. An IntersectionObserver (`rootMargin: '-45% 0px -45% 0px'`) copies the value of the section crossing the middle of the viewport onto the wall. The light pool is a radial gradient on `.night-wall::before`; each `data-light` sets its opacity/size; transitions 1.2s; no transition under reduced motion.

- [ ] **Step 1: Write the failing check `nightwall`:** `.night-wall` exists; `.hero-particles`, `.hero-orb`, `.hero-blob` count 0; wall `data-light` is `hero` at top; after scrolling `#gallery` to the viewport middle (wait 600ms) it is `warm`; after `#contact`, `dim`.
- [ ] **Step 2:** Run `node scripts/night-check.mjs nightwall`. Expected: FAIL (`.night-wall` missing).
- [ ] **Step 3:** Implement `NightWall()` (no props) and the CSS; remove the hero effects; add `data-light` attributes.
- [ ] **Step 4:** Rebuild, run `node scripts/night-check.mjs smoke nightwall`. Expected: both PASS.
- [ ] **Step 5:** Commit ("feat(night): night wall with section-aware light pool").

### Task 3: Lights up, room rules, calmer scroll

**Files:**
- Create: `src/lib/motion.js`, `src/lib/scrollTo.js`, `src/components/RoomRule.jsx`, `src/components/RoomRule.css`
- Modify: `src/App.jsx` (Lenis `lerp: 0.12`, `wheelMultiplier: 1`; replace both `<MorphDivider />` with RoomRules; remove `<ExhibitDolly />`, `<LiquidTransition />`; add RoomRule before `<Toolkit />`), `src/components/Navbar.jsx` (use `scrollToTarget`), `ProjectCard.jsx`, `Volunteering.jsx`, `Toolkit.jsx`, `Workshop.jsx`, `Contact.jsx`, `FeaturedBanner.jsx`, `NowBlock.jsx`, `Testimonials.jsx`, `Showreel.jsx`, `Guestbook.jsx` (swap their rise-in `initial/animate/transition` for `lightsUp`), `src/i18n/en.json`, `src/i18n/ar.json`
- Delete: `src/components/MorphDivider.{jsx,css}`, `src/components/LiquidTransition.{jsx,css}`, `src/components/ExhibitDolly.{jsx,css}`, `src/components/ExhibitCarouselMobile.{jsx,css}`
- Test: `scripts/night-check.mjs`

**Interfaces:**
- Produces: `lightsUp(active: boolean, delay = 0)` → props to spread on a `motion.*` element: `{ 'data-lights-up': '', initial: { opacity: 0, y: 8, filter: 'brightness(0.5)' }, animate: active ? { opacity: 1, y: 0, filter: 'brightness(1)' } : undefined, transition: { duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] } }`.
- Produces: `scrollToTarget(selector: string): void`: Lenis `scrollTo(el, { duration: 1.2 })` when `window.__lenis` exists and motion is allowed, otherwise `el.scrollIntoView()`; then `history.replaceState(null, '', selector)`.
- Produces: `RoomRule({ numeral: string, label: string })` → `<div class="room-rule" role="separator" aria-label={label}>` with a hairline and a small mono plate "Room {numeral} · {label}". i18n keys: `rooms.room` ("Room {{n}}" / "القاعة {{n}}"), `rooms.collection` ("The Collection" / "المجموعة"), `rooms.workshop` ("The Workshop" / "الورشة"), `rooms.archive` ("The Archive" / "الأرشيف"). Placement: I before Gallery (collection), II before Toolkit (workshop), III before Timeline (archive).

- [ ] **Step 1: Write the failing checks.** `scroll`: `.morph-divider`, `.liquid-transition` (or any element whose class starts with `liquid`), `.dolly`, `.exhibit-carousel` count 0; `.room-rule` count 3 with texts containing "Room I", "Room II", "Room III"; clicking the navbar "Gallery" link leaves `#gallery` top within 120px of the viewport top after 2s. `reduced` (reduced-motion context, desktop): after scrolling to the bottom and back, every `[data-lights-up]` element has computed `opacity` 1.
- [ ] **Step 2:** Run `node scripts/night-check.mjs scroll reduced`. Expected: FAIL.
- [ ] **Step 3:** Implement `motion.js`, `scrollTo.js`, `RoomRule`, the strings, and the swaps/deletions listed above.
- [ ] **Step 4:** Rebuild, run `node scripts/night-check.mjs smoke nightwall scroll reduced`. Expected: all PASS. Also `npx oxlint src`: ≤ 5 warnings.
- [ ] **Step 5:** Commit ("feat(night): sections light up; room rules replace dividers, dolly and liquid wipe").

### Task 4: Torch cursor

**Files:**
- Modify: `src/components/Cursor.jsx`, `src/components/Cursor.css`, `src/App.css` (remove `* { cursor: none; }`), `ProjectCard.css`, `FeaturedBanner.css`, `ProjectModal.css`, `Showreel.css`, `Preloader.css` (remove `cursor: none`), `scripts/vr-capture.mjs` (hide `.torch, .torch-label` instead of `.cursor-dot, .cursor-ring, .museum-cat`), `src/i18n/en.json`, `src/i18n/ar.json`
- Test: `scripts/night-check.mjs`

**Interfaces:**
- Produces: on `(pointer: fine)` only, `<div class="torch" aria-hidden>` (≈200px radial gold glow, `mix-blend-mode: screen`, eased with lerp 0.2; exact under reduced motion) and `<div class="torch-label" aria-hidden>` that shows the `data-cursor-label` value of the hovered element (found with `closest('[data-cursor-label]')` on `pointerover`, so no per-element listeners or MutationObserver). Labels are already translated strings set by callers; keys `cursor.view` ("View" / "عرض"), `cursor.open` ("Open" / "افتح"). Gallery cards set `data-cursor-label={t('cursor.view')}` in this task.

- [ ] **Step 1: Write the failing check `cursor`:** desktop: `.torch` exists; `getComputedStyle(document.body).cursor` is not `none` and no element under a gallery card has computed cursor `none`; hovering the first `.pcard` makes `.torch-label` visible with text "View"; in `ar`, text "عرض". Mobile context: `.torch` count 0.
- [ ] **Step 2:** Run `node scripts/night-check.mjs cursor`. Expected: FAIL.
- [ ] **Step 3:** Rewrite `Cursor()` (still no props, still mounted in `App.jsx`) and its CSS; remove the `cursor: none` rules; update `vr-capture.mjs`.
- [ ] **Step 4:** Rebuild, run `node scripts/night-check.mjs smoke cursor`. Expected: PASS.
- [ ] **Step 5:** Commit ("feat(night): torch cursor with exhibit labels; native pointer restored").

### Task 5: Frames and the gallery wall

**Files:**
- Create: `src/components/Frame.jsx`, `src/components/Frame.css`, `src/components/GalleryWall.jsx`, `src/components/GalleryWall.css`
- Modify: `src/components/ProjectCard.jsx` + `.css` (cover becomes a `Frame`; remove tilt motion values, `transformStyle`, `translateZ`), `src/components/Volunteering.jsx` + `.css` (photos become a row of framed prints opening `GalleryWall`), `src/components/FeaturedBanner.jsx` + `.css` (image in a `Frame`), `src/components/ProjectModal.jsx` (delete `Lightbox` export and use `GalleryWall`), `src/i18n/en.json`, `src/i18n/ar.json`
- Test: `scripts/night-check.mjs`

**Interfaces:**
- Produces: `Frame({ src: string, alt: string, ratio = '4 / 3', caption?: string, onOpen?: () => void, label?: string, loading = 'lazy', className = '' })` → `<figure class="frame">`; when `onOpen` is given the image sits in a `<button class="frame-open">` carrying `data-cursor-label={label}`. `src` goes through `resolveAsset`.
- Produces: `GalleryWall({ images: string[], startIndex: number, title: string, onClose: () => void })` → portal-free overlay `<div class="gallery-wall" role="dialog" aria-modal="true" aria-label={title}>`; current photo framed centre, neighbours dimmed at the sides; counter `<span class="gallery-wall-count">{i+1} / {n}</span>`; caption `"{title} · {t('wall.photo', { n })}"`; prev/next buttons; keys: ArrowRight/ArrowLeft move to the photo on that side (forward in LTR is right, forward in RTL is left); swipe; Escape calls `onClose` and `stopPropagation()`s so an enclosing room stays open; focus moves into the dialog and returns to the opener on close. Keys: `wall.photo` ("Photo {{n}}" / "صورة {{n}}"), `wall.prev`, `wall.next`, `wall.close` (both languages).

- [ ] **Step 1: Write the failing checks.** `frames`: every `.pcard` cover is inside `.frame`; no `.pcard` has an inline `transform` containing `rotateX`; `.vol-wall .frame` count ≥ 1. `wall`: clicking the first volunteering photo opens `.gallery-wall[role=dialog]` with count "1 / N"; ArrowRight → "2 / N"; Escape closes it and `document.activeElement` is the photo button that opened it. `wall-rtl`: same in `ar`, but ArrowLeft → "2 / N".
- [ ] **Step 2:** Run `node scripts/night-check.mjs frames wall wall-rtl`. Expected: FAIL.
- [ ] **Step 3:** Implement `Frame`, `GalleryWall`, and the swaps above.
- [ ] **Step 4:** Rebuild, run `node scripts/night-check.mjs smoke nightwall scroll reduced cursor frames wall wall-rtl`. Expected: all PASS.
- [ ] **Step 5:** Commit ("feat(night): framed pictures and the gallery wall viewer").

### Task 6: The exhibit room

**Files:**
- Create: `src/lib/useExhibitHash.js`
- Modify: `src/components/ProjectModal.jsx`, `src/components/ProjectModal.css` (panel → room; new order; top bar), `src/components/ProjectCard.jsx` (drop `layoutId`), `src/i18n/en.json`, `src/i18n/ar.json`
- Test: `scripts/night-check.mjs`

**Interfaces:**
- Consumes: `Frame`, `GalleryWall` (Task 5); `lightsUp` (Task 3).
- Produces: `useExhibitHash(projects, viewingProject, setViewingProject): void`: on open, `history.pushState(null, '', '#exhibit-' + id)` (skip if the hash already matches); on `popstate` or `hashchange` without a matching `#exhibit-<id>`, close; on load, open the project whose id matches; unknown ids do nothing. Closing via × or Escape calls `history.back()` when the room was opened with pushState, otherwise clears the hash with `replaceState`.
- Produces: room markup `<div class="exhibit-room" role="dialog" aria-modal="true" aria-labelledby="exhibit-room-title">` filling the viewport (`100vw × 100dvh`, `overflow-y: auto`, body scroll locked while open, Lenis stopped/started); top bar with `room.exhibit` ("Exhibit {{n}}" / "المعروض {{n}}"), `room.prev`, `room.next`, `room.close`; prev/next cycle through `projects` order and update the hash with `replaceState`. Content order per spec §5; screenshots as `Frame`s (2 columns ≥ 900px, 1 below) opening `GalleryWall` with `title={proj.title}`; write-up column `max-width: 68ch`.

- [ ] **Step 1: Write the failing checks.** `room`: clicking the first `.pcard` opens `.exhibit-room` whose width equals `innerWidth`; `location.hash` is `#exhibit-<that id>`; `page.goBack()` closes it. `room-deeplink`: loading `/digital-museum/#exhibit-p1797112800000` opens a room whose `#exhibit-room-title` contains "MMRC 26"; clicking next changes the title and the hash. `room-escape`: in that room, clicking the first screenshot opens `.gallery-wall`; Escape → wall gone, room still open; Escape → room gone. `room-badhash`: loading `#exhibit-does-not-exist` → no `.exhibit-room`, no page errors. `room-all`: for each project id in `src/data/projects.js` (import it in the script), loading its hash opens a room with its title and no page errors. `room-rtl`: in `ar`, ArrowLeft in the room's top bar focus moves to the next exhibit (title changes).
- [ ] **Step 2:** Run `node scripts/night-check.mjs room room-deeplink room-escape room-badhash room-all room-rtl`. Expected: FAIL.
- [ ] **Step 3:** Implement `useExhibitHash` and the room.
- [ ] **Step 4:** Rebuild, run all checks: `node scripts/night-check.mjs smoke nightwall scroll reduced cursor frames wall wall-rtl room room-deeplink room-escape room-badhash room-all room-rtl`. Expected: all PASS.
- [ ] **Step 5:** Commit ("feat(night): exhibits open as full-screen rooms with shareable links").

### Task 7: Full review pass and pull request

**Files:**
- Modify: `README.md` ("What's inside": exhibit rooms, gallery wall; mention `scripts/night-check.mjs`)
- Test: screenshots

- [ ] **Step 1:** Run every check (Task 6 Step 4 command) plus `npx oxlint src` (≤ 5 warnings) and `npm run build`.
- [ ] **Step 2:** Screenshot desktop and phone, English and Arabic: top of page, gallery, an exhibit room, the gallery wall. Look at each for clipped text, overlaps, and contrast (body copy in the room and on cards must stay ≥ 4.5:1 against its actual background; measure with computed colours).
- [ ] **Step 3:** Update the README, commit ("docs: README for exhibit rooms and gallery wall").
- [ ] **Step 4:** Push the branch and open a pull request against `main` describing each of the five changes, the builder's calls from the spec (dolly removed, native cursor kept, `#exhibit-<id>` links), and the screenshots.
