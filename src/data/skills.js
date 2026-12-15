// The toolkit: skills shown as proof, not as bars. Each skill lists only the
// exhibits whose own text (title, stack, write-up) mentions it, so a skill
// with no exhibit behind it never appears. Add a skill here and it will link
// itself to every project that uses it.

export const SKILL_GROUPS = [
  {
    id: 'hardware',
    skills: [
      { label: 'Microcontrollers (ESP32, Arduino)', match: /\besp32\b|\barduino\b|microcontroller/i },
      { label: 'PCB design', match: /\bpcb\b/i },
      { label: 'Motor control', match: /\bmotors\b|h-bridge|bts7960|l298n/i },
      { label: 'Sensors', match: /\bsensors\b/i },
      { label: 'C++ firmware', match: /c\+\+/i },
      { label: 'Thermal & power', match: /peltier|supercapacitor|heat-pipe/i },
    ],
  },
  {
    id: 'software',
    skills: [
      { label: 'React', match: /\breact\b/i },
      { label: 'TypeScript', match: /\btypescript\b/i },
      { label: 'Next.js', match: /\bnext\.js\b/i },
      { label: 'Databases', match: /postgres|firestore|prisma|\bsupabase\b/i },
      { label: 'three.js', match: /\bthree\.js\b/i },
      { label: 'Mobile apps', match: /swiftui|android|iphone app/i },
      { label: 'Automated testing', match: /\bvitest\b|\bplaywright\b/i },
      { label: 'Google Apps Script', match: /apps script/i },
    ],
  },
];

const projectText = (p) =>
  [p.title, p.subtitle, p.description, p.longDescription, ...(Array.isArray(p.tech) ? p.tech : [])]
    .filter(Boolean)
    .join(' \n ');

/** Groups with each skill's matching projects; empty skills and groups drop out. */
export function buildToolkit(projects) {
  const texts = projects.map(p => [p, projectText(p)]);
  return SKILL_GROUPS
    .map(g => ({
      id: g.id,
      skills: g.skills
        .map(s => ({ label: s.label, projects: texts.filter(([, txt]) => s.match.test(txt)).map(([p]) => p) }))
        .filter(s => s.projects.length > 0),
    }))
    .filter(g => g.skills.length > 0);
}
