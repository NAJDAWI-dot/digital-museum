# Hashem Najdawi — Digital Museum

My portfolio, built as a museum: robotics, embedded systems and web applications
shown as exhibits, each with a plaque, photos and a full write-up.

**Live:** https://najdawi-dot.github.io/digital-museum/

## What's inside

- **Hero** with the curator's portrait and a first-person intro
- **Gallery** of exhibits, filterable by discipline, each opening into a detail
  view with an exhibit plaque (problem, what I built, my role, the result),
  screenshots, 3D models and an audio guide
- **The Toolkit**: skills linked to the exhibits that prove them
  (`src/data/skills.js`)
- **The Workshop**: my latest public GitHub repositories, loaded live
- **Career Journey**, **Volunteering**, testimonials, contact and a guestbook
- English and Arabic (`src/i18n/`), with right-to-left layout for Arabic

## Stack

React 19 + Vite, Framer Motion, Lenis, i18next. Three.js and model-viewer for
3D exhibits (loaded only when an exhibit needs them). Supabase for the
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
