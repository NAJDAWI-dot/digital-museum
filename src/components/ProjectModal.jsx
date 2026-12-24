import React, { useEffect, useState, useRef, Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { isRealLink } from '../lib/assets';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import useExhibitHash from '../lib/useExhibitHash';
import Frame from './Frame';
import ExhibitReel from './ExhibitReel';
import ModelViewer from './ModelViewer';
import AudioGuide from './AudioGuide';
import GalleryWall from './GalleryWall';
import MatchVideo from './MatchVideo';
import RobotDoors from '../rooms/RobotDoors';
import CuratorChat from './CuratorChat';
import './ProjectModal.css';

const PLAQUE_KEYS = ['problem', 'built', 'role', 'result'];

// The Markdown renderer (react-markdown + its parser, ~100 KB) is only needed
// once an exhibit is opened and its write-up expanded, so it loads on demand
// instead of riding in the bundle every visitor downloads.
const ReactMarkdown = lazy(() => import('react-markdown'));

// Collapsed write-ups clip with CSS line-clamp, which doesn't clip
// predictably across mixed block elements (headings, lists) — so the
// clamped preview shows plain stripped text instead of rendered Markdown.
// Past write-ups were typed by hand with ad-hoc conventions CommonMark
// doesn't recognize: a leading tab before a list number reads as an
// indented code block (4-space/1-tab rule), and "•" isn't a bullet marker
// remark understands. Normalize both to real Markdown before parsing.
function normalizeMarkdown(text) {
  return text
    .replace(/\n[ \t]*(\d+)\.\t+/g, '\n$1. ')
    .replace(/(^|\n)[ \t]*•[ \t]*/g, '$1- ');
}

function stripMarkdown(text) {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1')
    .replace(/^[-•]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\n+/g, ' ')
    .trim();
}

// Form controls keep their own arrow keys (the audio guide's scrubber, chat).
const ownsArrows = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"], [role="slider"]');

// Each exhibit opens as its own room: the whole screen, lit from above, with
// the picture hung large, its plaque, the write-up in a readable column and
// the photographs framed through it. #exhibit-<id> in the address makes the
// room shareable and lets Back close it.
export default function ProjectModal() {
  const { viewingProject, setViewingProject, projects } = useMuseum();
  const { t } = useTranslation();
  const proj = viewingProject;
  const open = !!proj;
  const index = proj ? projects.findIndex(p => p.id === proj.id) : -1;
  // The audio-guide handset number = the exhibit's position in the gallery.
  const exhibitNumber = index + 1;
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [reelOpen, setReelOpen] = useState(false);
  const [curatorOpen, setCuratorOpen] = useState(false);
  const roomRef = useRef(null);

  useExhibitHash(projects, viewingProject, setViewingProject);

  // A reel needs at least two frames to be worth playing.
  const reelFrames = proj ? [proj.coverImage, ...(proj.screenshots || [])].filter(Boolean).length : 0;
  const writeup = normalizeMarkdown(proj?.longDescription || proj?.description || '');

  const step = (d) => {
    if (index < 0 || projects.length < 2) return;
    setViewingProject(projects[(index + d + projects.length) % projects.length]);
  };

  // A new exhibit starts at the top of its room, with nothing open on top.
  useEffect(() => {
    setCuratorOpen(false);
    setLightboxIdx(null);
    roomRef.current?.scrollTo?.(0, 0);
  }, [proj?.id]);

  // The page behind is locked while the room is open.
  useEffect(() => {
    if (!open) return;
    lockScroll();
    return unlockScroll;
  }, [open]);

  // Focus moves into the room on open and back to the opener on close
  // (not on every prev/next step, which keeps focus on the button pressed).
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    roomRef.current?.focus();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); };
  }, [open]);

  const trapFocus = (e) => {
    if (e.key !== 'Tab' || !roomRef.current) return;
    const focusables = roomRef.current.querySelectorAll(
      'a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])'
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === roomRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  // Escape closes whatever is on top: the reel, then the curator chat, then
  // the room (the gallery wall handles its own Escape first). Left/right walk to the neighbouring exhibit; in Arabic the
  // next exhibit is on the left.
  useEffect(() => {
    if (!open) return;
    const rtl = document.documentElement.dir === 'rtl';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (reelOpen) { setReelOpen(false); return; }
        if (curatorOpen) { setCuratorOpen(false); return; }
        setViewingProject(null);
        return;
      }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !reelOpen && !curatorOpen && !ownsArrows(e.target)) {
        e.preventDefault();
        const towardEnd = e.key === 'ArrowRight' ? !rtl : rtl;
        step(towardEnd ? 1 : -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const allScreenshots = proj?.screenshots || [];
  const plaqueKeys = proj ? PLAQUE_KEYS.filter(k => proj.plaque?.[k]?.trim()) : [];
  const meta = proj ? [proj.category, proj.year, proj.status].filter(Boolean).join(' · ') : '';

  return (
    <>
      <AnimatePresence>
        {proj && (
          <motion.div
            className="exhibit-room"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exhibit-room-title"
            tabIndex={-1}
            ref={roomRef}
            onKeyDown={trapFocus}
            data-lenis-prevent="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="room-bar">
              <span className="room-bar-number serif">
                {t('room.exhibit', { n: String(exhibitNumber).padStart(2, '0') })}
              </span>
              {reelFrames >= 2 && (
                <button type="button" className="room-reel mono" onClick={() => setReelOpen(true)}>
                  ▶ {t('modal.playReel')}
                </button>
              )}
              <div className="room-bar-nav">
                <button type="button" className="room-btn room-prev" onClick={() => step(-1)} aria-label={t('room.prev')} disabled={projects.length < 2}>‹</button>
                <button type="button" className="room-btn room-next" onClick={() => step(1)} aria-label={t('room.next')} disabled={projects.length < 2}>›</button>
                <button type="button" className="room-btn room-close" onClick={() => setViewingProject(null)} aria-label={t('room.close')}>×</button>
              </div>
            </div>

            {/* Keyed by exhibit so stepping to the next one lights it up afresh. */}
            <motion.article
              key={proj.id}
              className="room-inner"
              initial={{ opacity: 0, filter: 'brightness(0.5)' }}
              animate={{ opacity: 1, filter: 'brightness(1)', transitionEnd: { filter: 'none' } }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            >
              <Frame
                className="room-cover"
                src={proj.coverImage}
                background={proj.color}
                alt={proj.title}
                ratio="16 / 9"
                loading="eager"
                sizes="(max-width: 1200px) 96vw, 1200px"
                onOpen={proj.coverImage ? () => setLightboxIdx(-1) : undefined}
                label={t('cursor.view')}
              />

              <header className="room-head">
                {meta && <span className="room-meta mono">{meta}</span>}
                <h2 id="exhibit-room-title" className="room-title serif">{proj.title}</h2>
                {proj.subtitle && <p className="room-subtitle">{proj.subtitle}</p>}
                {proj.audio && (
                  <div className="room-audio">
                    {/* key: switching projects unmounts and stops the clip */}
                    <AudioGuide key={proj.id} src={proj.audio} number={exhibitNumber} timestamps={proj.audioTimestamps} />
                  </div>
                )}
                <RobotDoors exhibit={proj.id} />
              </header>

              {proj.video && (
                <section className="room-section room-video">
                  <h3 className="modal-heading serif">{t('modal.video')}</h3>
                  <MatchVideo key={proj.id} src={proj.video} poster={proj.coverImage} title={`${proj.title} — ${t('modal.video')}`} />
                </section>
              )}

              <div className="room-column">
                {/* Exhibit plaque — the 30-second read. Only filled lines show. */}
                {plaqueKeys.length > 0 && (
                  <dl className="modal-plaque">
                    {plaqueKeys.map(k => (
                      <div className="modal-plaque-row" key={k}>
                        <dt className="modal-plaque-label mono">{t(`modal.plaque.${k}`)}</dt>
                        <dd className="modal-plaque-text">{proj.plaque[k]}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                {writeup && (
                  <div className="modal-long-desc modal-long-desc-md">
                    <Suspense fallback={<p>{stripMarkdown(writeup)}</p>}>
                      <ReactMarkdown>{writeup}</ReactMarkdown>
                    </Suspense>
                  </div>
                )}
              </div>

              {allScreenshots.length > 0 && (
                <section className="room-section room-shots-wrap" aria-label={t('modal.screenshots')}>
                  <h3 className="modal-heading serif">{t('modal.screenshots')}</h3>
                  <div className="room-shots">
                    {allScreenshots.map((src, i) => (
                      <Frame
                        key={i}
                        src={src}
                        alt={`${proj.title} — ${t('wall.photo', { n: i + 1 })}`}
                        ratio="4 / 3"
                        onOpen={() => setLightboxIdx(i)}
                        label={t('cursor.view')}
                      />
                    ))}
                  </div>
                </section>
              )}

              <div className="room-column">
                {/* Maquette — interactive 3D model, only when one is set */}
                {proj.model && (
                  <section className="room-section">
                    <h3 className="modal-heading serif">{t('modal.maquette')}</h3>
                    <ModelViewer src={proj.model} poster={proj.coverImage} label={proj.title} />
                  </section>
                )}

                {proj.tech?.length > 0 && (
                  <section className="room-section">
                    <h3 className="modal-heading serif">{t('modal.stack')}</h3>
                    <div className="modal-tech-list">
                      {proj.tech.map((tag, i) => (
                        <span key={i} className="modal-tech-tag mono">{tag}</span>
                      ))}
                    </div>
                  </section>
                )}

                {/* Instructor — only when the project credits one */}
                {proj.instructor?.name && (
                  <section className="room-section">
                    <h3 className="modal-heading serif">{t('modal.instructor')}</h3>
                    <ul className="modal-collab-list">
                      <li className="modal-collab-item">
                        {isRealLink(proj.instructor.url) ? (
                          <a href={proj.instructor.url} className="modal-collab-name" target="_blank" rel="noreferrer">{proj.instructor.name}</a>
                        ) : (
                          <span className="modal-collab-name">{proj.instructor.name}</span>
                        )}
                        {(proj.instructor.title || proj.instructor.organization) && (
                          <span className="modal-collab-role mono">
                            {[proj.instructor.title, proj.instructor.organization].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </li>
                    </ul>
                  </section>
                )}

                {proj.collaborators?.length > 0 && (
                  <section className="room-section">
                    <h3 className="modal-heading serif">{t('modal.collaborators')}</h3>
                    <ul className="modal-collab-list">
                      {proj.collaborators.map((c, i) => (
                        <li key={i} className="modal-collab-item">
                          {isRealLink(c.url) ? (
                            <a href={c.url} className="modal-collab-name" target="_blank" rel="noreferrer">{c.name}</a>
                          ) : (
                            <span className="modal-collab-name">{c.name}</span>
                          )}
                          {c.role && <span className="modal-collab-role mono">{c.role}</span>}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {(isRealLink(proj.repo) || isRealLink(proj.link)) && (
                  <div className="modal-actions room-section">
                    {isRealLink(proj.repo) && (
                      <a href={proj.repo} className="modal-btn modal-btn-outline mono" target="_blank" rel="noreferrer">
                        {t('modal.repository')}
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                          <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                        </svg>
                      </a>
                    )}
                    {isRealLink(proj.link) && (
                      <a href={proj.link} className="modal-btn modal-btn-gold mono" target="_blank" rel="noreferrer">
                        {t('modal.visitLive')}
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M5 12h14M12 5l7 7-7 7"/>
                        </svg>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </motion.article>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exhibit reel */}
      <AnimatePresence>
        {reelOpen && proj && (
          <ExhibitReel project={proj} onClose={() => setReelOpen(false)} />
        )}
      </AnimatePresence>

      {/* Gallery wall */}
      <AnimatePresence>
        {lightboxIdx !== null && proj && (
          <GalleryWall
            images={lightboxIdx === -1 ? [proj.coverImage] : allScreenshots}
            startIndex={lightboxIdx === -1 ? 0 : lightboxIdx}
            title={proj.title}
            onClose={() => setLightboxIdx(null)}
          />
        )}
      </AnimatePresence>

      {/* Ask the Curator — a fixed FAB rather than squeezed into the swatch
          header, so it never fights the reel button/close button for space
          at small widths. Hidden while its own panel is open. */}
      <AnimatePresence>
        {proj && !curatorOpen && (
          <motion.button
            type="button"
            className="curator-fab"
            onClick={() => setCuratorOpen(true)}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.25 }}
            aria-label="Ask the Curator"
          >
            💬
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {curatorOpen && proj && (
          <CuratorChat project={proj} onClose={() => setCuratorOpen(false)} />
        )}
      </AnimatePresence>
    </>
  );
}
