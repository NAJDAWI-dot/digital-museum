import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { buildToolkit } from '../data/skills';
import { isRealLink, photo } from '../lib/assets';
import { incrementCount } from '../utils/counterApi';
import Over from './Over';
import './Quick.css';

// The three to show someone with half a minute: the site 51 teams used, the
// vaccine box and the second sumo robot. If one is ever removed, the next exhibit
// with a result on its plaque takes its place.
const BEST = ['p1797112800000', 'p1783455970646', 'p1790362723639'];

export default function Quick({ onClose, onOpen }) {
  const { t } = useTranslation();
  const { projects, settings } = useMuseum();
  const skills = useMemo(() => buildToolkit(projects), [projects]);
  const best = useMemo(() => {
    const chosen = BEST.map(id => projects.find(p => p.id === id)).filter(Boolean);
    const next = projects.filter(p => !chosen.includes(p) && p.plaque?.result?.trim());
    return [...chosen, ...next].slice(0, 3);
  }, [projects]);
  const outside = { target: '_blank', rel: 'noopener noreferrer' };

  return (
    <Over label={t('quick.title')} className="quick" onClose={onClose}>
      <div className="over-top">
        <p className="quick-kicker">{t('quick.title')}</p>
        <button type="button" className="over-btn over-btn--round" onClick={onClose} aria-label={t('quick.close')}>×</button>
      </div>
      <div className="quick-body">
        <header className="quick-who">
          <h2 className="serif">{t('hero.curatorName')}</h2>
          <p className="quick-role">{t('quick.role')}</p>
          <div className="quick-actions">
            {isRealLink(settings?.cvLink) && <a className="over-btn over-btn--main" href={settings.cvLink} {...outside} onClick={() => incrementCount('cv-downloads', 'up')}>{t('film.links.cv')}</a>}
            {settings?.email && <a className="over-btn" href={`mailto:${settings.email}`}>{t('film.links.email')}</a>}
            {isRealLink(settings?.social?.linkedin) && <a className="over-btn" href={settings.social.linkedin} {...outside}>{t('film.links.linkedin')}</a>}
            {isRealLink(settings?.social?.github) && <a className="over-btn" href={settings.social.github} {...outside}>{t('film.links.github')}</a>}
          </div>
        </header>

        <ol className="quick-best" aria-label={t('quick.best')}>
          {best.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => onOpen(p)}>
                {p.coverImage && <img {...photo(p.coverImage, '(max-width: 820px) 34vw, 30vw')} alt="" />}
                <span className="quick-text">
                  <b className="serif" dir="auto">{p.title}</b>
                  <span dir="auto">{p.plaque?.result?.trim() || p.plaque?.built?.trim() || p.subtitle}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <dl className="quick-skills">
          {skills.map(g => (
            <div key={g.id}>
              <dt>{t(`toolkit.groups.${g.id}`)}</dt>
              <dd><bdi>{g.skills.map(s => s.label).join(' · ')}</bdi></dd>
            </div>
          ))}
        </dl>
      </div>
    </Over>
  );
}
