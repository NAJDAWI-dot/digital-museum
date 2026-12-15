import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import ArchivesRoom from './ArchivesRoom';
import { award, hasAchievement, huntComplete, TOTAL_PLAQUES } from '../lib/achievements';
import LottieBadge from './anim/LottieBadge';
import goldSeal from '../assets/lottie/gold-seal.json';
import './VisitorDelight.css';

const TOUR_SECTIONS = ['hero', 'featured', 'gallery', 'career', 'volunteering', 'testimonials', 'contact', 'guestbook'];

/** Mounts every visitor-delight feature and owns the shared toast rail:
 * plaque-hunt progress, the full-tour and historian observers, and the
 * archives key. One component so App.jsx stays clean.
 *
 * Medals earned just by browsing (full tour, historian, film buff, signing
 * the guestbook) are still recorded for the Archives Room, but no longer pop
 * a toast mid-visit — only the plaque hunt, which a visitor starts on
 * purpose by clicking a plaque, answers with a toast. */
const TOASTED_ACHIEVEMENTS = new Set(['plaque-hunter', 'archivist']);
export default function VisitorDelight() {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState([]);
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [hasKey, setHasKey] = useState(huntComplete);

  const pushToast = useCallback((toast) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { ...toast, id }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4200);
  }, []);

  // Achievement + plaque events → toasts.
  useEffect(() => {
    const onAchievement = (e) => {
      if (!TOASTED_ACHIEVEMENTS.has(e.detail?.id)) return;
      // seal: true renders the animated gold-seal Lottie instead of an emoji.
      pushToast({ seal: true, title: t('delight.achievement'), body: e.detail.title });
    };
    const onPlaque = (e) => {
      const { count, total } = e.detail;
      setHasKey(count >= TOTAL_PLAQUES);
      pushToast(
        count >= total
          ? { icon: '🗝️', title: t('delight.allPlaques'), body: t('delight.keyAppears') }
          : { icon: '🜲', title: t('delight.plaqueFound', { count, total }), body: t('delight.keepLooking') }
      );
    };
    const onPlaqueStatus = (e) => {
      const { count, total } = e.detail;
      pushToast(
        count >= total
          ? { icon: '🗝️', title: t('delight.huntComplete'), body: t('delight.keyInFooter') }
          : { icon: '🜲', title: t('delight.plaquesCollected', { count, total }), body: t('delight.alreadyHave') }
      );
    };
    window.addEventListener('museum:achievement', onAchievement);
    window.addEventListener('museum:plaque', onPlaque);
    window.addEventListener('museum:plaque-status', onPlaqueStatus);
    return () => {
      window.removeEventListener('museum:achievement', onAchievement);
      window.removeEventListener('museum:plaque', onPlaque);
      window.removeEventListener('museum:plaque-status', onPlaqueStatus);
    };
  }, [pushToast]);

  // Open-archives requests (from the footer key).
  useEffect(() => {
    const onOpen = () => setArchivesOpen(true);
    window.addEventListener('museum:open-archives', onOpen);
    return () => window.removeEventListener('museum:open-archives', onOpen);
  }, []);

  // Full tour: every wing seen at least once. Threshold must stay near
  // zero: sections like the gallery and timeline are several viewports
  // tall, so "25% visible at once" can be geometrically impossible.
  useEffect(() => {
    if (hasAchievement('full-tour')) return;
    const seen = new Set();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) seen.add(entry.target.id);
      }
      if (seen.size >= TOUR_SECTIONS.filter(id => document.getElementById(id)).length) {
        award('full-tour');
        observer.disconnect();
      }
    }, { threshold: 0.05 });
    // Guestbook is lazy-loaded — retry attachment briefly until its section exists.
    let attempts = 0;
    const attach = () => {
      TOUR_SECTIONS.forEach(id => {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      });
      if (++attempts < 10) setTimeout(attach, 2000);
    };
    attach();
    return () => observer.disconnect();
  }, []);

  // Historian: a real dwell in the career wing — 8s while any part of it
  // is on screen. The old version demanded 35% of the section visible at
  // once, which a multi-viewport-tall timeline can never satisfy, so the
  // medal was unearnable.
  useEffect(() => {
    if (hasAchievement('historian')) return;
    const el = document.getElementById('career');
    if (!el) return;
    let timer = null;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!timer) timer = setTimeout(() => { award('historian'); observer.disconnect(); }, 8_000);
      } else {
        clearTimeout(timer);
        timer = null;
      }
    }, { threshold: 0.05 });
    observer.observe(el);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, []);

  return (
    <>
      <ArchivesRoom open={archivesOpen} onClose={() => setArchivesOpen(false)} />

      {hasKey && !archivesOpen && (
        <button
          type="button"
          className="archives-key mono"
          onClick={() => setArchivesOpen(true)}
          title="The Restricted Archives"
        >
          🗝️ Restricted Archives
        </button>
      )}

      <div className="delight-toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              className="delight-toast"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            >
              {t.seal ? (
                <LottieBadge animationData={goldSeal} size={34} className="delight-toast-icon" />
              ) : (
                <span className="delight-toast-icon">{t.icon}</span>
              )}
              <span>
                <strong className="mono">{t.title}</strong>
                <em className="serif">{t.body}</em>
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
