import React, { useMemo, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { lightsUp } from '../lib/motion';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { buildToolkit } from '../data/skills';
import Stage3D from '../stage/Stage3D';
import Crest from './Crest';
import './Toolkit.css';

/* The toolkit — skills shown as proof. Each skill is an engraved label with
   the exhibits that use it beneath; tapping one opens that exhibit. */
export default function Toolkit() {
  const { projects, setViewingProject } = useMuseum();
  const { t } = useTranslation();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const groups = useMemo(() => buildToolkit(projects), [projects]);

  // The object on the bench and its label in the list light up together.
  const live = useRef({ hot: null });
  const [picked, setPicked] = useState(null);
  const light = (label) => { live.current.hot = label; };
  const labels = groups.flatMap(g => g.skills.map(s => s.label));

  if (groups.length === 0) return null;

  return (
    <section id="toolkit" className="toolkit-section" data-light="soft" ref={ref}>
      <div className="container">
        <header className="toolkit-header">
          <Crest sign="gear" />
          <h2 className="toolkit-title serif">{t('toolkit.title')}</h2>
          <p className="toolkit-subtitle mono">{t('toolkit.subtitle')}</p>
        </header>
        <div className="animated-rule toolkit-rule"></div>

        <Stage3D
          key={labels.join()} name="toolkit" data={{ labels }} live={live} drag className="toolkit-bench" label={t('stage.toolkit')}
          onPick={(label) => { const next = label === picked ? null : label; setPicked(next); light(next); }}
        />

        <div className="toolkit-groups">
          {groups.map((g, gi) => (
            <motion.div
              key={g.id}
              className="toolkit-group"
              {...lightsUp(inView, gi * 0.12)}
            >
              <h3 className="toolkit-group-title mono">{t(`toolkit.groups.${g.id}`)}</h3>
              <ul className="toolkit-list">
                {g.skills.map(s => (
                  <li
                    key={s.label}
                    className={`toolkit-skill ${picked === s.label ? 'is-picked' : ''}`}
                    onMouseEnter={() => light(s.label)} onMouseLeave={() => light(picked)}
                    onFocus={() => light(s.label)} onBlur={() => light(picked)}
                  >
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
