import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useInView } from 'framer-motion';
import { lightsUp } from '../lib/motion';
import { useRef } from 'react';
import { useMuseum } from '../context/MuseumContext';
import { getCount, incrementCount } from '../utils/counterApi';
import Magnetic from './anim/Magnetic';
import SlidingNumber from './anim/SlidingNumber';
import Stage3D from '../stage/Stage3D';
import { has3D } from '../stage/gate';
import './Contact.css';

const CV_COUNTER_KEY = 'cv-downloads';

export default function Contact() {
  const { settings } = useMuseum();
  const { t } = useTranslation();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-50px' });

  const [cvDownloads, setCvDownloads] = useState(null);

  // Read the download count only once the section is on screen.
  useEffect(() => {
    if (!inView) return;
    getCount(CV_COUNTER_KEY).then(count => {
      if (count !== null) setCvDownloads(count);
    });
  }, [inView]);

  const handleCvClick = () => {
    incrementCount(CV_COUNTER_KEY, 'up').then(count => {
      if (count !== null) setCvDownloads(count);
    });
  };

  return (
    <section id="contact" className="contact-section" data-light="dim" ref={ref}>
      <div className="container">
        <motion.div 
          className="contact-inner"
          {...lightsUp(inView)}
        >
          <div className="contact-content">
            <h2 className="contact-title serif">{t('contact.title')}</h2>
            <p className="contact-desc">
              {t('contact.desc')}
            </p>
            
            <div className="contact-actions">
              <Magnetic>
                <a href={`mailto:${settings.email}`} className="contact-btn primary">
                  <span className="mono">{t('contact.getInTouch')}</span>
                </a>
              </Magnetic>
              {settings.cvLink && (
                <Magnetic>
                  <a
                    href={settings.cvLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="contact-btn secondary"
                    onClick={handleCvClick}
                  >
                    <span className="mono">{t('contact.downloadCv')}</span>
                  </a>
                </Magnetic>
              )}
            </div>

            {settings.cvLink && cvDownloads !== null && (
              <p className="contact-cv-count mono">
                <SlidingNumber value={cvDownloads} /> {t('contact.cvDownloads')}
              </p>
            )}
          </div>

          <div className={`contact-visual ${has3D() ? 'contact-visual--stage' : ''}`}>
            <Stage3D
              name="monogram" drag label={t('stage.monogram')}
              fallback={<><div className="contact-circle"></div><div className="contact-circle-inner"></div></>}
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
