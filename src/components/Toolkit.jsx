import React, { useMemo, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { buildToolkit } from '../data/skills';
import './Toolkit.css';

/* The toolkit — skills shown as proof. Each skill is an engraved label with
   the exhibits that use it beneath; tapping one opens that exhibit. */
export default function Toolkit() {
  const { projects, setViewingProject } = useMuseum();
  const { t } = useTranslation();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const groups = useMemo(() => buildToolkit(projects), [projects]);

  if (groups.length === 0) return null;

  return (
    <section id="toolkit" className="toolkit-section" data-light="soft" ref={ref}>
      <div className="container">
        <header className="toolkit-header">
          <h2 className="toolkit-title serif">{t('toolkit.title')}</h2>
          <p className="toolkit-subtitle mono">{t('toolkit.subtitle')}</p>
        </header>
        <div className="animated-rule toolkit-rule"></div>

        <div className="toolkit-groups">
          {groups.map((g, gi) => (
            <motion.div
              key={g.id}
              className="toolkit-group"
              initial={{ opacity: 0, y: 30 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: gi * 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              <h3 className="toolkit-group-title mono">{t(`toolkit.groups.${g.id}`)}</h3>
              <ul className="toolkit-list">
                {g.skills.map(s => (
                  <li key={s.label} className="toolkit-skill">
                    <span className="toolkit-skill-name serif">{s.label}</span>
                    <span className="toolkit-proof">
                      {s.projects.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          className="toolkit-proof-link"
                          onClick={() => setViewingProject(p)}
                        >
                          {p.title}
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
