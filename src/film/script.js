// Turns the museum's own data into what the film shows, so an edit in the
// editor reaches the film too.
import { SCREENS, screenSpan, yearSpan } from './cut';
import { isRealLink, photoAt } from '../lib/assets';

const SUMO = 'p1782930214093';
const SUMO_2 = 'p1790362723639';
const VACCINE = 'p1783455970646';

// Who recorded what is heard; the licences ask for the first two names.
const SOUND_BY = ['Erdie', 'HazMattt', 'hullum', 'mypantsfelldown', 'qubodup', 'EcoDTR'];

const unique = (names) => {
  const seen = new Set();
  return names.map((n) => (n || '').trim()).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
};

export function writeScript({ projects, timeline, volunteering, settings }, t) {
  const exhibit = (id) => projects.find((p) => p.id === id);
  // A sumo match on film, whichever of the robots fought it.
  const match = [exhibit(SUMO), exhibit(SUMO_2)].find((p) => p?.video);
  const shown = projects.filter((p) => p.coverImage);
  const web = shown.filter((p) => p.category === 'Web Application').slice(0, SCREENS.length);
  const built = shown.filter((p) => p.category !== 'Web Application');
  // Walls take eight pictures: every built exhibit first, then a second look at them.
  const second = built
    .filter((p) => p.screenshots?.some((s) => s !== p.coverImage))
    .map((p) => ({ ...p, coverImage: p.screenshots.find((s) => s !== p.coverImage) }));
  const frame = (p) => ({ src: photoAt(p.coverImage, 1280), title: p.title });

  const line = (from, to, key, project) => ({
    from,
    to,
    title: t(`film.say.${key}.title`),
    text: t(`film.say.${key}.text`, { defaultValue: '' }),
    project,
  });
  const says = [
    line(0.145, 0.195, 'robot', exhibit(SUMO)),
    line(0.2, 0.247, 'body'),
    line(0.257, 0.318, 'motors'),
    line(0.522, 0.57, 'search'),
    line(0.578, 0.628, 'attack'),
    // With a real match on film, this is the moment to offer it.
    { ...line(0.655, 0.697, 'out', match), action: 'film.real' },
    line(0.79, 0.848, 'museum'),
    line(0.911, 0.943, 'vaccine', exhibit(VACCINE)),
    ...web.map((p, i) => {
      const [a, b] = screenSpan(i, web.length);
      return {
        from: a + (b - a) * 0.3,
        to: b - (b - a) * 0.02,
        wide: true,
        title: p.title,
        text: p.plaque?.result || p.plaque?.built || p.subtitle,
        project: p,
      };
    }),
  ];

  return {
    show: {
      frames: [...built, ...second].map(frame),
      screens: web.map(frame),
      prints: volunteering
        .filter((v) => v.photos?.length)
        .slice(0, 10)
        .map((v) => ({ src: photoAt(v.photos[0], 960), title: v.eventTitle || v.title })),
    },
    says,
    years: timeline.slice(0, 6).map((e, i, all) => {
      const [from, to] = yearSpan(i, all.length);
      return { from, to, year: e.year, title: e.title, place: e.organization };
    }),
    parts: ['blade', 'sensors', 'motors', 'line', 'drivers', 'brain'].map((key) => ({
      key,
      title: t(`film.parts.${key}.title`),
      text: t(`film.parts.${key}.text`),
    })),
    credits: [
      { head: t('film.credits.exhibits'), names: unique(projects.map((p) => p.title)) },
      { head: t('film.credits.with'), names: unique(projects.flatMap((p) => (p.collaborators || []).map((c) => c.name))) },
      { head: t('film.credits.guided'), names: unique(projects.map((p) => p.instructor?.name)) },
      { head: t('film.credits.events'), names: unique(volunteering.map((v) => v.eventTitle)) },
      { head: t('film.credits.sound'), names: SOUND_BY },
    ].filter((c) => c.names.length),
    links: [
      settings?.email && { key: 'email', href: `mailto:${settings.email}` },
      isRealLink(settings?.social?.github) && { key: 'github', href: settings.social.github },
      isRealLink(settings?.social?.linkedin) && { key: 'linkedin', href: settings.social.linkedin },
      isRealLink(settings?.cvLink) && { key: 'cv', href: settings.cvLink },
    ].filter(Boolean),
  };
}
