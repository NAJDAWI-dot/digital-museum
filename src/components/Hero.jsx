import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useMuseum } from '../context/MuseumContext';
import { photo, isRealLink } from '../lib/assets';
import { incrementCount } from '../utils/counterApi';
import { startTour } from './GuidedTour';
import { playFilm } from '../film/gate';
import { enterRoom } from '../rooms/rooms';
import RobotDoors from '../rooms/RobotDoors';
import Stage3D from '../stage/Stage3D';
import { has3D } from '../stage/gate';
import BrassPlaque from './BrassPlaque';
import SplittingText from './anim/SplittingText';
import Magnetic from './anim/Magnetic';
import ShimmeringText from './anim/ShimmeringText';
import './Hero.css';

const EASE = [0.16, 1, 0.3, 1];

// One rehearsed entrance, sequenced from a single container so every element
// rises in the same breath the moment the curtain lifts.
const stage = {
  hidden: {},
  // Trails the curtain by a beat so the headline's mask-rise lands in the open
  // view, not behind the lifting preloader.
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.18 } },
};
const rise = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.9, ease: EASE } },
};
// The curator's portrait is hung, not slid in: it rises a touch later than the
// headline and the photo settles from a slight zoom, like a frame being placed.
const hang = {
  hidden: { opacity: 0, y: 34 },
  show: { opacity: 1, y: 0, transition: { duration: 1.1, ease: EASE, delay: 0.35 } },
};
const slideIn = {
  hidden: { opacity: 0, x: -20 },
  show: { opacity: 1, x: 0, transition: { duration: 0.8, ease: EASE } },
};

export default function Hero({ revealed = true }) {
  const { projects, settings } = useMuseum();
  const portrait = settings?.portrait;
  const { t, i18n } = useTranslation();
  // Arabic letters must stay connected — per-character splitting would break
  // the script's shaping, so Arabic gets the plain (still mask-risen) line.
  const isAr = i18n.language === 'ar';

  const exhibitCount = String(projects.length).padStart(2, '0');
  const disciplineCount = new Set(projects.map(p => p.category)).size;

  const anim = revealed ? 'show' : 'hidden';

  return (
    <section className={`hero ${revealed ? 'hero--revealed' : ''}`} id="hero" data-light="hero">
      <motion.div
        className="container hero-content"
        variants={stage}
        initial="hidden"
        animate={anim}
      >
        <div className="hero-layout">
          <div className="hero-main">
            <motion.div className="hero-eyebrow section-label" variants={slideIn}>
              <ShimmeringText text={t('hero.eyebrow')} />
            </motion.div>

            {/* Headline: per-character rise + focus-pull (SplittingText), gated
                on the curtain reveal rather than viewport visibility — the same
                blur language the old lineRise had, at letter grain. */}
            <h1 className="hero-headline-wrap">
              <span className="hero-headline serif">
                {isAr ? t('hero.line1') : <SplittingText text={t('hero.line1')} active={revealed} delay={0.25} stagger={0.035} />}
              </span>
              <span className="hero-headline serif hero-headline--italic">
                {isAr ? t('hero.line2') : <SplittingText text={t('hero.line2')} active={revealed} delay={0.55} stagger={0.035} />}
                {' '}
                <span className="hero-gold-outline">
                  {isAr ? t('hero.line3') : <SplittingText text={t('hero.line3')} active={revealed} delay={0.95} stagger={0.045} />}
                </span>
              </span>
            </h1>

            <div className="hero-bottom">
              <motion.p className="hero-desc" variants={rise}>
                {t('hero.desc')}
              </motion.p>

              <motion.div className="hero-cta" variants={rise}>
                <Magnetic>
                  <a href="#gallery" className="hero-btn">
                    <span>{t('hero.enter')}</span>
                    <span className="hero-btn-arrow">{isAr ? '←' : '→'}</span>
                  </a>
                </Magnetic>
                <div className="hero-links">
                  <Magnetic strength={0.18}>
                    <button type="button" className="hero-tour-link hero-quick mono" onClick={() => enterRoom('quick')}>
                      {t('hero.quick')}
                    </button>
                  </Magnetic>
                  <Magnetic strength={0.18}>
                    <button type="button" className="hero-tour-link hero-film mono" onClick={playFilm}>
                      {t('film.watch')}
                    </button>
                  </Magnetic>
                  <Magnetic strength={0.18}>
                    <button type="button" className="hero-tour-link mono" onClick={startTour}>
                      {t('hero.tour')}
                    </button>
                  </Magnetic>
                  {isRealLink(settings?.cvLink) && (
                    <Magnetic strength={0.18}>
                      {/* Same counter key as the contact section's CV button. */}
                      <a
                        href={settings.cvLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hero-tour-link mono"
                        onClick={() => incrementCount('cv-downloads', 'up')}
                      >
                        {t('hero.cv')} ↓
                      </a>
                    </Magnetic>
                  )}
                </div>
              </motion.div>
            </div>
          </div>

          {/* The curator: a framed portrait with an engraved placard, so the
              first thing a visitor meets is the person behind the collection.
              Until a photo is set in the editor, a monogram holds the frame.
              With 3D, his robot stands here instead, under the portrait. */}
          <motion.figure className={`hero-portrait ${has3D() ? 'hero-portrait--stage' : ''}`} variants={hang}>
            {has3D() && (
              <div className="hero-stage" data-cursor-label={t('stage.turn')}>
                <Stage3D key={portrait || ''} name="hero" data={{ portrait }} drag label={t(portrait ? 'stage.heroPortrait' : 'stage.hero')} />
                <span className="hero-stage-hint mono" aria-hidden="true">{t('stage.turn')}</span>
              </div>
            )}
            {!has3D() && <div className="hero-portrait-frame">
              {portrait ? (
                <img
                  className="hero-portrait-img"
                  {...photo(portrait, '(max-width: 768px) 120px, 380px')}
                  alt={t('hero.portraitAlt')}
                  width="480"
                  height="600"
                  fetchPriority="high"
                  decoding="async"
                />
              ) : (
                <span className="hero-portrait-monogram serif" aria-hidden="true">HN</span>
              )}
            </div>}
            <figcaption className="hero-portrait-plaque">
              <span className="mono hero-portrait-kicker">{t('hero.curatorLabel')}</span>
              <span className="serif hero-portrait-name">{t('hero.curatorName')}</span>
              <span className="mono hero-portrait-role">{t('hero.curatorRole')}</span>
            </figcaption>
            {has3D() && <RobotDoors />}
          </motion.figure>
        </div>
      </motion.div>

      {/* Catalogue line — real counts, placard voice */}
      <motion.div
        className="hero-meta"
        initial={{ opacity: 0, y: 20 }}
        animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
        transition={{ delay: 0.95, duration: 0.9, ease: EASE }}
      >
        <span className="mono hero-catalogue">
          {t('hero.catalogue', { exhibits: exhibitCount, disciplines: disciplineCount })}
        </span>
        <BrassPlaque id={1} />
      </motion.div>

      {/* Scroll indicator */}
      <motion.div
        className="hero-scroll-hint"
        initial={{ opacity: 0 }}
        animate={revealed ? { opacity: 1 } : { opacity: 0 }}
        transition={{ delay: 1.4, duration: 1 }}
      >
        <div className="hero-scroll-line"></div>
        <span className="mono">{t('hero.scroll')}</span>
      </motion.div>
    </section>
  );
}
