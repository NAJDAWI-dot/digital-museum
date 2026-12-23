import React, { useRef, useState } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import { lightsUp } from '../lib/motion';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import Frame from './Frame';
import GalleryWall from './GalleryWall';
import BrassPlaque from './BrassPlaque';
import ShimmeringText from './anim/ShimmeringText';
import Stage3D from '../stage/Stage3D';
import Crest from './Crest';
import './Volunteering.css';

/* "2025 - Present" → "2025" for the engraved ghost numeral. */
const ghostYear = (year) => (String(year).match(/\d{4}/) || [String(year).slice(0, 4)])[0];

/* The wing of service — engraved plaques on the museum wall. Each entry is a
   double-framed plaque with an oversized ghost year (the hero's gold-outline
   treatment) and its photos hung beside it as a row of framed prints. */
/* The wall shows the latest few plaques; the rest wait behind "Show more". */
const VISIBLE_DEFAULT = 3;

export default function Volunteering() {
  const { volunteering } = useMuseum();
  const { t } = useTranslation();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  // { photos: [...], idx: number, title } while the gallery wall is open, else null
  const [lightbox, setLightbox] = useState(null);
  const [showAll, setShowAll] = useState(false);

  if (!volunteering || volunteering.length === 0) return null;

  // Every event's first photo, then second looks, for the turning ring.
  const seen = [0, 1, 2].flatMap(n => volunteering.filter(v => v.photos?.[n]).map(v => ({ v, n })));

  // Entries are stored newest-first, so the first three are the latest.
  const visible = showAll ? volunteering : volunteering.slice(0, VISIBLE_DEFAULT);
  const hiddenCount = volunteering.length - VISIBLE_DEFAULT;

  return (
    <section id="volunteering" className="volunteering-section" data-light="soft" ref={ref}>
      <div className="container">
        <header className="vol-header">
          <div>
            <Crest sign="hands" />
            <h2 className="vol-title serif">{t('vol.title')}</h2>
            <p className="vol-subtitle mono"><ShimmeringText text={t('vol.subtitle')} /> <BrassPlaque id={4} /></p>
          </div>
          <span className="vol-count mono">
            {String(volunteering.length).padStart(2, '0')} {t('vol.entries', { count: volunteering.length })}
          </span>
        </header>
        <div className="animated-rule vol-rule"></div>

        {seen.length > 3 && (
          <Stage3D
            name="ring" data={{ photos: seen.map(({ v, n }) => v.photos[n]) }} drag className="vol-ring" label={t('stage.ring')}
            onPick={(i) => { const { v, n } = seen[i]; setLightbox({ photos: v.photos, idx: n, title: v.eventTitle || v.title }); }}
          />
        )}

        <ul className="vol-wall">
          {visible.map((item, i) => (
            <motion.li
              key={item.id}
              className={`vol-plaque ${i % 2 === 1 ? 'vol-plaque--flip' : ''}`}
              {...lightsUp(inView, (i % VISIBLE_DEFAULT) * 0.12)}
            >
              <span className="vol-ghost serif" aria-hidden="true">{ghostYear(item.year)}</span>

              <div className="vol-plaque-inner">
                <div className="vol-text">
                  <span className="vol-year mono">{item.year}</span>
                  {/* The opportunity name headlines the plaque; the role becomes
                      its byline. Entries without one keep the old role-as-headline
                      layout, and duplicate lines (title === eventTitle, or org
                      restating the event) collapse away. */}
                  <h3 className="vol-role serif">{item.eventTitle || item.title}</h3>
                  {item.eventTitle && item.eventTitle !== item.title && (
                    <span className="vol-roleline mono">{item.title}</span>
                  )}
                  {item.organization && item.organization !== item.eventTitle && (
                    <span className="vol-org">{item.organization}</span>
                  )}
                  {item.description && <p className="vol-desc">{item.description}</p>}
                </div>

                {item.photos?.length > 0 && (
                  <div className="vol-prints" role="group" aria-label={`Photos from ${item.eventTitle || item.title}`}>
                    {item.photos.map((src, pi) => (
                      <Frame
                        key={pi}
                        className="vol-print"
                        src={src}
                        ratio="4 / 3"
                        alt={`${item.eventTitle || item.title} — ${t('wall.photo', { n: pi + 1 })}`}
                        label={t('cursor.view')}
                        onOpen={() => setLightbox({ photos: item.photos, idx: pi, title: item.eventTitle || item.title })}
                      />
                    ))}
                  </div>
                )}
              </div>
            </motion.li>
          ))}
        </ul>

        {volunteering.length > VISIBLE_DEFAULT && (
          <div className="vol-more-wrap">
            <button
              type="button"
              className="vol-more mono"
              onClick={() => setShowAll(s => !s)}
              aria-expanded={showAll}
            >
              {showAll ? t('vol.showFewer') : t('vol.showMore', { count: hiddenCount })}
            </button>
          </div>
        )}
      </div>

      <AnimatePresence>
        {lightbox && (
          <GalleryWall
            images={lightbox.photos}
            startIndex={lightbox.idx}
            title={lightbox.title}
            onClose={() => setLightbox(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
