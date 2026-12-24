import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { MotionConfig } from 'framer-motion';
import { MuseumProvider, useMuseum } from './context/MuseumContext';
import Cursor from './components/Cursor';
import NightWall from './components/NightWall';
import Elevator from './components/Elevator';
import Preloader from './components/Preloader';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Showreel from './components/Showreel';
import FeaturedBanner from './components/FeaturedBanner';
import NowBlock from './components/NowBlock';
import Gallery from './components/Gallery';
import Toolkit from './components/Toolkit';
import Workshop from './components/Workshop';
import Timeline from './components/Timeline';
import Volunteering from './components/Volunteering';
import Testimonials from './components/Testimonials';
import Contact from './components/Contact';
import Footer from './components/Footer';
import ProjectModal from './components/ProjectModal';
import GuidedTour from './components/GuidedTour';
import VisitorDelight from './components/VisitorDelight';
import StatusRoom from './components/StatusRoom';
import ScrollProgress from './components/anim/ScrollProgress';
import RoomRule from './components/RoomRule';
import { useTranslation } from 'react-i18next';
import Lenis from 'lenis';
import { roomInAddress, watchRooms } from './rooms/rooms';
import { FILM_EVENT, canPlayFilm, markSeen, opensWithFilm } from './film/gate';
import './App.css';
import './components/Deco.css';

// Lazy-loaded: pulls in @supabase/supabase-js (~200kB), which every visitor would
// otherwise pay for just to reach a below-the-fold, optional guestbook section.
const Guestbook = lazy(() => import('./components/Guestbook'));

// The whole editor (forms, uploaders, moderation, analytics) is owner-only —
// visitors shouldn't download a byte of it. Loaded on first open, then kept
// mounted so AnimatePresence exit animations keep working.
const AdminPanel = lazy(() => import('./components/AdminPanel'));

// The opening film brings three.js and two 3D models, so it only loads when it
// is going to play. If that fails, the visitor simply gets the museum.
const MuseumFilm = lazy(() => import('./film/MuseumFilm').catch(() => ({ default: NoFilm })));
function NoFilm({ onLeave }) {
  useEffect(() => { onLeave(); }, [onLeave]);
  return null;
}
// The rooms that open over the page, each loaded when it is first entered.
const ROOMS = {
  drive: lazy(() => import('./rooms/Drive')),
  parts: lazy(() => import('./rooms/Bench')),
  quick: lazy(() => import('./rooms/Quick')),
};
const FILM_FADE_MS = 700; // matches .film--leaving

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function MuseumApp() {
  const { settings, adminPanel, setViewingProject } = useMuseum();
  const { t } = useTranslation();

  // Latches true on the first editor open — from then on the panel stays
  // mounted (hidden by its own AnimatePresence) so closing animates properly.
  const [editorTouched, setEditorTouched] = useState(false);
  useEffect(() => { if (adminPanel) setEditorTouched(true); }, [adminPanel]);

  // Read the preference once so it stays stable across renders and effect deps.
  const [reduced] = useState(prefersReducedMotion);

  // Two moments, deliberately separate so the hand-off is seamless:
  //  · revealed      → the curtain is lifting; the hero choreography may start.
  //  · preloaderGone → the lift has finished; the preloader can unmount.
  // Reduced-motion visitors start past both (no curtain, no choreography wait).
  const [revealed, setRevealed] = useState(reduced);
  const [preloaderGone, setPreloaderGone] = useState(reduced);

  // Stable identity across renders — Preloader's effect depends on these, and
  // onReveal() itself triggers a parent re-render; an inline arrow here would
  // hand Preloader a new function every time, re-running its effect mid-animation
  // and restarting the whole entering→counting→exiting sequence from scratch.
  const handleReveal = useCallback(() => setRevealed(true), []);
  const handleDone = useCallback(() => setPreloaderGone(true), []);

  // on → leaving (fading into the museum) → off. The hero waits for the film.
  const [film, setFilm] = useState(() => (opensWithFilm() ? 'on' : 'off'));
  const openedFrom = useRef(null);
  useEffect(() => {
    const start = () => {
      if (!canPlayFilm()) return;
      openedFrom.current = document.activeElement; // the museum goes inert, which drops focus
      setFilm('on');
    };
    window.addEventListener(FILM_EVENT, start);
    return () => window.removeEventListener(FILM_EVENT, start);
  }, []);
  const leaveFilm = useCallback((project) => {
    markSeen();
    setFilm(f => (f === 'on' ? 'leaving' : f));
    if (project) setViewingProject(project);
  }, [setViewingProject]);
  useEffect(() => {
    if (film === 'leaving') {
      const gone = setTimeout(() => setFilm('off'), FILM_FADE_MS);
      return () => clearTimeout(gone);
    }
    if (film === 'off' && openedFrom.current) {
      // Back to the button that opened the film, unless an exhibit has taken
      // over. The browser can go on treating the museum as inert for a few
      // frames after the attribute is gone, so try until the focus lands.
      const button = openedFrom.current;
      openedFrom.current = null;
      let tries = 30;
      const refocus = () => {
        if (document.activeElement !== document.body || document.querySelector('.exhibit-room')) return;
        button.focus({ preventScroll: true });
        if (tries-- > 0) requestAnimationFrame(refocus);
      };
      requestAnimationFrame(refocus);
    }
  }, [film]);

  // An address such as …/#drive opens its room at once.
  const [room, setRoom] = useState(roomInAddress);
  const rooms = useRef(null);
  useEffect(() => {
    rooms.current = watchRooms(setRoom);
    return rooms.current.off;
  }, []);
  const closeRoom = useCallback(() => rooms.current.leave(), []);
  const openExhibit = useCallback((project) => {
    rooms.current.leave(true);
    setViewingProject(project);
  }, [setViewingProject]);
  const Room = room && preloaderGone ? ROOMS[room] : null;

  useEffect(() => {
    if (reduced) return; // native scrolling; Lenis smoothing off

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 2,
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    // Exposed so menu links and the guided tour can glide without fighting Lenis.
    window.__lenis = lenis;

    return () => { lenis.destroy(); delete window.__lenis; };
  }, [reduced]);

  // Safety net: never leave the curtain up if the preloader stalls
  // (hidden tab pausing rAF, an extension breaking timers, etc).
  useEffect(() => {
    if (reduced) return;
    const failsafe = setTimeout(() => { setRevealed(true); setPreloaderGone(true); }, 6000);
    return () => clearTimeout(failsafe);
  }, [reduced]);

  // GoatCounter analytics: activates automatically the moment an owner fills in
  // a real site code via the admin Settings panel — does nothing until then.
  useEffect(() => {
    const siteCode = settings?.goatcounterSiteCode;
    if (!siteCode) return;

    const script = document.createElement('script');
    script.src = '//gc.zgo.at/count.js';
    script.async = true;
    script.setAttribute('data-goatcounter', `https://${siteCode}.goatcounter.com/count`);
    document.head.appendChild(script);

    return () => { document.head.removeChild(script); };
  }, [settings?.goatcounterSiteCode]);

  return (
    <>
      <Cursor />
      {!preloaderGone && (
        <Preloader onReveal={handleReveal} onDone={handleDone} />
      )}
      {film !== 'off' && (
        <Suspense fallback={<div className="film-hold" />}>
          <MuseumFilm curtainUp={revealed} leaving={film === 'leaving'} onLeave={leaveFilm} />
        </Suspense>
      )}
      <div className="site-wrapper grain-overlay" inert={film === 'on'}>
        <NightWall />
        <ScrollProgress />
        <Navbar revealed={revealed && film !== 'on'} />
        <Elevator revealed={revealed && film !== 'on'} />
        <main>
          <Hero revealed={revealed && film !== 'on'} />
          <Showreel />
          <NowBlock />
          <FeaturedBanner />
          <RoomRule numeral="I" label={t('rooms.collection')} behind="robot" />
          <Gallery />
          <RoomRule numeral="II" label={t('rooms.workshop')} behind="gears" />
          <Toolkit />
          <Workshop />
          <RoomRule numeral="III" label={t('rooms.archive')} behind="prints" />
          <Timeline />
          <Volunteering />
          <Testimonials />
          <Contact />
          <Suspense fallback={null}>
            <Guestbook />
          </Suspense>
        </main>
        <Footer />
      </div>
      {editorTouched && (
        <Suspense fallback={null}>
          <AdminPanel />
        </Suspense>
      )}
      <ProjectModal />
      {Room && (
        <Suspense fallback={<div className="over" />}>
          <Room onClose={closeRoom} onOpen={openExhibit} />
        </Suspense>
      )}
      <GuidedTour />
      <VisitorDelight />
      <StatusRoom />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <MuseumProvider>
        <MuseumApp />
      </MuseumProvider>
    </MotionConfig>
  );
}
