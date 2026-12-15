# Gallery at Night: design

**Date:** 2026-12-15 · **Status:** approved direction ("run with the gallery at night design")

## Intent

Hashem felt the scroll animation, cursor, picture display, exhibit
presentation and background all needed changing. Today they read as a pile of
separate effects added one at a time: a gliding scroll, rise-in sections,
wavy gold dividers, a liquid wipe, a 3D corridor of cards, a trailing ring
cursor, tilting cards, tilted photo stacks, and orbs, blobs and particles that
exist only at the top of the page.

The fix is one idea carried everywhere: **a gallery at night**. The visitor
walks a dark museum; light, not motion, does the work. Things are lit, framed
and hung, and nothing flies in.

This follows PRODUCT.md: "the museum is the message", "restraint earns the
gold", "craft is visible in the details", and the anti-reference against
generic effects.

## Goals

1. **Background:** one continuous dark wall behind the whole page, with a
   soft pool of light that follows the section in view. Replaces the hero-only
   particles, orbs and blobs.
2. **Scroll:** sections *light up* as they arrive (fade from dim to lit,
   little or no travel) instead of sliding in. Wavy dividers and the liquid
   wipe become thin rules with catalogue numbers. Scrolling stays smooth but
   less floaty.
3. **Cursor:** a soft torch-like glow around the pointer that turns into a
   small label ("View", "Open") over exhibits and photos.
4. **Pictures:** framed with a mat, like hung artwork, everywhere (gallery
   covers, exhibit images, volunteering prints, featured banner). No 3D tilt.
   Photos open into a full-screen **gallery wall** you step through left and
   right, with a counter and caption.
5. **Exhibits:** each opens as its own full-screen **room** instead of a
   pop-up panel: a large framed image, title, plaque, then the write-up in a
   readable column with pictures placed through it.

## Non-goals

- No content changes (projects, timeline, copy) and no changes to the editor.
- No new libraries. Framer Motion, Lenis and the existing stack stay.
- The hero portrait, toolkit, workshop, plaques, guestbook, guided tour,
  audio guide, curator chat, 3D model viewer and highlights reel keep working
  as they do; only how they are lit and framed changes.

## Anti-goals (a failure even if it works)

- More effects than today, or effects competing with each other.
- Anything that lowers text contrast below WCAG AA or makes reading harder.
- Motion that ignores `prefers-reduced-motion`.
- A slower or heavier site, especially on phones (no canvas loops, no
  full-page blur filters running every frame).
- Glows that read as generic "dark SaaS".

## Constraints

- React 19 + Vite, Framer Motion (`MotionConfig reducedMotion="user"` in
  `App.jsx`), Lenis smooth scroll, i18next with English and Arabic (RTL).
- Deployed to GitHub Pages under `/digital-museum/`.
- Mobile is a first-class target: touch has no cursor, and earlier work found
  sticky + 3D transforms break on real phones (`ExhibitDolly.jsx` comment).
- Touch targets ≥44px, visible focus states, keyboard-operable dialogs.

## Approaches considered

1. **Re-light in place (picked).** Keep the existing section components and
   change their motion, framing and backdrop through a few shared pieces: a
   page-wide night wall, a shared "lights up" motion preset, a `Frame`
   component, a `GalleryWall` viewer, and the exhibit room replacing the
   modal panel. Lowest risk, touches every section lightly, and keeps all
   current features.
2. **One scroll-driven lighting engine.** A single controller that knows
   every section and drives all light, reveal and background state from
   scroll position. Most cohesive in theory, but a rewrite of how every
   section animates. Too much risk for the gain.
3. **CSS-only restyle.** Swap colours and remove effects without new
   components. Cheapest, but can't deliver the gallery wall or the exhibit
   room, which were part of the approved design.

Hashem handed over the how ("run with it"); approach 1 is the builder's call.

## The design

### 1. Night wall (background)

- A fixed layer behind all content (`NightWall`), mounted once in `App.jsx`:
  near-black wall (`--ink`) with a very faint vertical falloff, the existing
  film grain kept, and one large soft **light pool**: a radial gradient
  anchored near the top-centre of the viewport, warm gold at low opacity.
- The pool changes gently per section: each major section carries a
  `data-light` value (e.g. `warm`, `soft`, `dim`), an IntersectionObserver
  sets a CSS variable on the wall, and the pool's intensity and position ease
  between values with a CSS transition (no per-frame JS).
- The hero's particle canvas, orbs and morphing blobs are removed. The hero
  keeps a stronger pool over the headline and portrait.
- Reduced motion: pool is static (no transitions).

### 2. Scroll and reveals

- Lenis stays, less floaty: `lerp` 0.07 → about 0.12, `wheelMultiplier`
  1.1 → 1.0.
- A shared motion preset in `src/lib/motion.js`, **lightsUp**: from
  `opacity 0, filter brightness(0.5), y 8px` to `opacity 1, brightness(1),
  y 0` over ~0.9s with the site's ease. Every section and card that currently
  rises 20–56px (`ProjectCard`, `Volunteering`, `Toolkit`, `Workshop`,
  `Contact`, `FeaturedBanner`, `NowBlock`, `Testimonials`, `Showreel`,
  `Guestbook`) uses it instead. The hero headline's letter animation stays.
- `MorphDivider` (wavy gold line) is replaced by `RoomRule`: a thin hairline
  with a small catalogue label on it ("Room II · The Collection"), labels in
  both languages.
- `LiquidTransition` is removed. Menu links scroll smoothly to their section
  with Lenis (`scrollTo(target, { duration: ~1.2 })`), or jump instantly
  under reduced motion.
- **Builder's call:** `ExhibitDolly` (the 3D corridor of the first four
  projects) and its mobile carousel are removed. They repeat the gallery
  right below them and are the strongest "trick" on the page; the gallery
  now follows the featured banner directly.

### 3. Torch cursor

- Replaces the dot + trailing ring. On fine pointers only, a soft radial
  glow (~200px, gold at low opacity, `mix-blend-mode: screen`) follows the
  pointer with light easing, so dark surfaces brighten slightly where you
  look.
- Over elements carrying `data-cursor-label` (gallery cards, photos, exhibit
  room images), a small pill label appears beside the pointer ("View",
  "Open", "Next"), translated.
- **Builder's call:** the native cursor comes back (`* { cursor: none }` and
  the per-component `cursor: none` rules go). The torch is ambient light, not
  a replacement pointer, so the site never depends on it.
- Reduced motion: no easing (glow sits exactly on the pointer).

### 4. Framed pictures and the gallery wall

- A `Frame` component: dark mat (padding), a thin gold fillet line, a soft
  wall shadow, the image `object-fit: cover` inside, optional caption plate
  below. Hover/focus "lights" it: brightness 0.85 → 1 and a brighter fillet.
- Used for gallery card covers, exhibit room images, volunteering photos
  (a tidy row of framed prints instead of tilted stacks), and the featured
  banner image.
- Gallery cards lose the mouse-driven 3D tilt and the `translateZ` body.
- `GalleryWall` replaces `Lightbox` (both callers: the exhibit and
  volunteering): full-screen dark room, one photo large in a frame at the
  centre, its neighbours dimly visible at the edges, step left/right with
  arrows, keyboard and swipe, a "3 / 7" counter and a caption plate
  ("Project title · Photo 3"). Escape or × closes; focus is trapped and
  returned.

### 5. The exhibit room

- `ProjectModal`'s centred 720px panel becomes a full-screen room
  (`100vw × 100dvh`, scrolls inside, the page behind is hidden).
- Top bar: catalogue number ("Exhibit 03"), previous/next exhibit, close ×.
- Order inside: large framed cover → title and subtitle → audio guide →
  plaque → write-up in a ~68ch column → screenshots as framed figures (two
  across on desktop, one on phones) opening the gallery wall → 3D model →
  stack → instructor and collaborators → links → curator chat. Everything the
  modal shows today is kept.
- **Builder's call:** opening a room adds `#exhibit-<id>` to the address, so a
  room can be shared and the browser Back button closes it. Loading the site
  with that address opens the room.
- The card-to-modal shared-element morph (`layoutId`) is dropped; the room
  lights up instead.

## Verification

There is no test suite in the repo. Each step is verified with
`npm run build`, `npx oxlint src` (no new warnings) and a Playwright script
that screenshots desktop (1440×900) and phone (390×844), English and Arabic,
and checks: no page errors; reduced-motion visitors see everything without
animation; the exhibit room opens from a card, from `#exhibit-<id>`, and
closes with Back and Escape; the gallery wall steps with arrow keys; text
contrast of body copy stays ≥4.5:1.

## Left to the builder

Exact pool colours and opacities, easing durations, the `data-light` value
per section, the room's catalogue labels, and how the torch blends on light
images (it may need to dim over photos).
