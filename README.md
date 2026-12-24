# Hashem Najdawi — Digital Museum

My portfolio, built as a museum: robotics, embedded systems and web applications
shown as exhibits, each with a plaque, photos and a full write-up.

**Live:** https://najdawi-dot.github.io/digital-museum/

## What's inside

The whole site is lit like a gallery at night: one dark wall behind every
section, with a soft pool of light that follows the section you're reading.
Sections brighten as they arrive, pictures hang in frames, and on a mouse or
trackpad a faint torch follows the pointer.

- **The film**: a first visit opens on a two-minute 3D film (`src/film/`). The
  camera circles my sumo robot, takes it apart, follows a match, then walks the
  hall, the web projects on giant screens, the archive and the credits. It
  plays by itself, scrolling takes over the camera, and Skip goes straight to
  the museum. "Watch the film" in the hero plays it again. The speaker button
  turns on its sound: real recordings, placed where they happen on screen.
  The match is a small physics simulation (`match.js`), the hall's lamps light
  its stone (`light.js`), and the picture goes through a camera lens with focus,
  motion blur and soft contact shadows (`lens.js`).
- **The tower** (`src/stage/tower.js`): the museum is one tall round tower, and
  the page's background sinks through it as you scroll. It brightens while you
  move and dims when you stop to read. A **lift** at the side (a dial on phones)
  shows the room you are in and rides to any other.
- **Three rooms over the page** (`src/rooms/`), each with its own link:
  `#drive` puts robot 311 in the visitor's hands for a best-of-three sumo match
  (keys or thumb; the picture is `src/drive/arena.js`, the physics
  `src/drive/physics.js`), `#take-apart` is the same robot in pieces with what
  each part does and why it is there, and `#30-seconds` is the whole portfolio
  on one page, for a CV or a message. Its three projects are `BEST` in
  `src/rooms/Quick.jsx`.
- **Living photos** (`src/stage/pictures.js`): every photo arrives under gold
  leaf that turns over into the picture, ripples like water under the pointer
  and billows when the page scrolls fast. In the photo viewer it breaks into
  golden tiles that settle as the next one. The plain photo is always there
  underneath, and is all that visitors with reduced motion see.
- **3D throughout** (`src/stage/`): the robot on a plinth you can turn, vaulted
  doorways between rooms, a showroom of every exhibit, the toolkit as objects,
  a robot that drives down the timeline, a ring of event photos, and the
  initials in gold. Visitors without a graphics card, or saving data, get the
  same museum without it.
- **Hero** with the curator's portrait and a first-person intro
- **Gallery** of exhibits, filterable by discipline. Each exhibit opens as its
  own full-screen **room**: framed cover, plaque (problem, what I built, my
  role, the result), the write-up, framed screenshots, 3D model and audio
  guide. A room has its own address (`/#exhibit-<id>`), so it can be shared,
  and Back closes it.
- **Gallery wall**: photos (exhibit screenshots, volunteering prints) open
  full screen, one at a time, stepped with arrows, keys or a swipe
- **The Toolkit**: skills linked to the exhibits that prove them
  (`src/data/skills.js`)
- **The Workshop**: my latest public GitHub repositories, loaded live
- **Career Journey**, **Volunteering**, testimonials, contact and a guestbook
- English and Arabic (`src/i18n/`), with right-to-left layout for Arabic

## Stack

React 19 + Vite, Framer Motion, Lenis, i18next. Three.js for the film
and the 3D in the pages, and with model-viewer for exhibits' own models (loaded
only when needed). Supabase for the
guestbook, owner sign-in and the curator chat. Hosted on GitHub Pages.

## Run it locally

```bash
npm install
npm run dev
```

The site runs without any keys. The guestbook, owner sign-in and curator chat
need Supabase; put these in a `.env.local` file (never commit it):

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_TURNSTILE_SITE_KEY=...
```

Other commands: `npm run build`, `npm run preview`, `npm run lint`.

Behaviour checks for the film, 3D, lighting, rooms and gallery wall (Playwright must be
installed; it isn't a dependency) run against a production preview:

```bash
npm run build && npx vite preview --port 4173 --strictPort &
node scripts/night-check.mjs
```

## Editing content

All content lives in `src/data/projects.js`: projects, site settings,
timeline, testimonials and volunteering.

The easiest way to change it is the **live editor** on the site itself. Open
it at `/#editor` or press **Ctrl/⌘ + Shift + E**, then sign in. Saving commits
the new `projects.js` to `main`, which redeploys the site. Images uploaded in
the editor are moved into `public/images/` by `scripts/extract-images.mjs`
during the deploy.

The hero portrait is set in the editor under **Global Settings → Curator
Portrait**.

The film reads the same data: web project covers go on the big screens, other
exhibits hang in the hall, volunteering photos line the archive, and
collaborators and instructors are named in the credits. Its own captions are
under `film` in `src/i18n/`. The two CAD models it shows are in `public/film/`,
and the order and timing of the shots are in `src/film/cut.js`. Its recordings
are in `public/film/sound/`; `CREDITS.md` there says who made them. Keep that
file and the names in the film's credits: two of the licences require it.
The sounds of the match follow the simulation, so changing a weight or a grip in
`match.js` moves them too. On a slow machine the film lowers its resolution
first, then drops the lens effects, then the floor's reflections.

The showroom shows a real model for the sumo robot and the vaccine box
(`MODELS` in `src/components/Showroom.jsx`), web projects on screens, and every
other exhibit as a framed photo. Each skill in `src/data/skills.js` has an
object in `src/stage/parts.js`; a skill without one is simply left off the bench.

Photos are kept full size in `public/images/`; each build makes the smaller
copies that pages actually load (`scripts/light-photos.mjs`). An exhibit with a
`video` (a YouTube link, or a link to an .mp4, set under Media in the editor)
shows it in its room, and the film offers a sumo robot's after the match. Clips kept in the
repository live in `public/videos/`.

The film stays closed for visitors who prefer reduced motion or save data, on
devices without a graphics card, and for links to an exhibit. It plays once per
tab.

## Deploy and automation

| Workflow | What it does |
|---|---|
| `deploy.yml` | Builds and publishes to GitHub Pages on every push to `main` |
| `render-highlights.yml`, `auto-render.yml`, `render-trailer.yml` | Render the highlights reel and project trailers on a self-hosted runner |
| `watchdog.yml`, `runner-heartbeat.yml` | Check the site, database, counters and runner; results go to the `status` branch |
| `link-check.yml` | Checks every link on the site |
| `visual-regression.yml` | Screenshots the site after deploys to catch layout changes |
| `backup.yml` | Nightly backup of the Supabase data |

The `status` branch holds monitoring data only. Don't merge it into `main`.

Supabase functions and SQL migrations are in `supabase/`.
