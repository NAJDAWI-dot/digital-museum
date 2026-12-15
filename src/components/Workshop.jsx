import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { isRealLink } from '../lib/assets';
import './Workshop.css';

const SHOWN = 6;
const CACHE_MS = 60 * 60 * 1000; // one hour, per browser session

/* "https://github.com/NAJDAWI-dot" → "NAJDAWI-dot" */
const githubUser = (url) => {
  if (!isRealLink(url)) return null;
  const m = String(url).match(/github\.com\/([^/?#]+)/i);
  return m ? m[1] : null;
};

async function loadRepos(user) {
  const key = `workshop:${user}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.repos;
  } catch { /* private mode or bad JSON: fetch fresh */ }

  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(user)}/repos?sort=pushed&per_page=30`);
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const repos = (await res.json())
    .filter(r => !r.fork && !r.archived && !r.private)
    .slice(0, SHOWN)
    .map(r => ({
      id: r.id,
      name: r.name,
      url: r.html_url,
      description: r.description,
      language: r.language,
      stars: r.stargazers_count,
      pushedAt: r.pushed_at,
    }));
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), repos })); } catch { /* ignore */ }
  return repos;
}

/* The workshop — the latest repositories, read live from GitHub the moment
   the section comes into view (no request for visitors who never scroll
   this far). If GitHub can't be reached, only the link to the profile shows. */
export default function Workshop() {
  const { settings } = useMuseum();
  const { t, i18n } = useTranslation();
  const ref = useRef(null);
  const near = useInView(ref, { once: true, margin: '300px' });
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const [repos, setRepos] = useState(null); // null = not loaded, [] = none/failed
  const profile = settings?.social?.github;
  const user = githubUser(profile);

  useEffect(() => {
    if (!near || !user) return;
    let cancelled = false;
    loadRepos(user)
      .then(r => { if (!cancelled) setRepos(r); })
      .catch(() => { if (!cancelled) setRepos([]); });
    return () => { cancelled = true; };
  }, [near, user]);

  if (!user) return null;

  const fmtDate = (iso) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, { month: 'short', year: 'numeric' }).format(new Date(iso));
    } catch { return iso.slice(0, 7); }
  };

  return (
    <section id="workshop" className="workshop-section" data-light="soft" ref={ref}>
      <div className="container">
        <header className="workshop-header">
          <div>
            <h2 className="workshop-title serif">{t('workshop.title')}</h2>
            <p className="workshop-subtitle mono">{t('workshop.subtitle')}</p>
          </div>
          <a className="workshop-all mono" href={profile} target="_blank" rel="noopener noreferrer">
            {t('workshop.seeAll')}
          </a>
        </header>
        <div className="animated-rule workshop-rule"></div>

        {repos === null && (
          <ul className="workshop-grid" aria-hidden="true">
            {Array.from({ length: 3 }, (_, i) => <li key={i} className="workshop-card workshop-card--ghost" />)}
          </ul>
        )}

        {repos && repos.length > 0 && (
          <ul className="workshop-grid">
            {repos.map((r, i) => (
              <motion.li
                key={r.id}
                initial={{ opacity: 0, y: 24 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.7, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
              >
                <a className="workshop-card" href={r.url} target="_blank" rel="noopener noreferrer">
                  <span className="workshop-name serif">{r.name}</span>
                  {r.description && <span className="workshop-desc">{r.description}</span>}
                  <span className="workshop-meta mono">
                    {r.language && <span>{r.language}</span>}
                    {r.stars > 0 && <span aria-label={t('workshop.stars', { count: r.stars })}>★ {r.stars}</span>}
                    <span>{t('workshop.updated', { date: fmtDate(r.pushedAt) })}</span>
                  </span>
                </a>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
