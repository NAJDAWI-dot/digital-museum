import { useEffect, useRef } from 'react';

const PREFIX = '#exhibit-';

const idFromHash = () =>
  window.location.hash.startsWith(PREFIX) ? decodeURIComponent(window.location.hash.slice(PREFIX.length)) : null;

// Keeps an open exhibit room in the address bar as #exhibit-<id>, so a room
// can be shared, reloading reopens it, and the browser's Back button closes
// it. Unknown ids are ignored.
export default function useExhibitHash(projects, viewingProject, setViewingProject) {
  // True while the room's history entry is one we pushed, so closing it with
  // × or Escape can step Back instead of leaving a dead entry behind.
  const pushed = useRef(false);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  // Address → room: on load, and on Back/Forward or a pasted link.
  useEffect(() => {
    const sync = () => {
      const id = idFromHash();
      const match = id && projectsRef.current.find(p => String(p.id) === id);
      if (match) setViewingProject(match);
      else { pushed.current = false; setViewingProject(null); }
    };
    if (idFromHash()) sync();
    const onNav = () => {
      // Only react to exhibit addresses, or to leaving one; other hashes
      // (#gallery, #editor) belong to other parts of the page.
      if (idFromHash() || document.querySelector('.exhibit-room')) sync();
    };
    window.addEventListener('popstate', onNav);
    window.addEventListener('hashchange', onNav);
    return () => {
      window.removeEventListener('popstate', onNav);
      window.removeEventListener('hashchange', onNav);
    };
  }, [setViewingProject]);

  // Room → address.
  const id = viewingProject?.id ?? null;
  useEffect(() => {
    const current = idFromHash();
    if (id !== null) {
      if (current === String(id)) return;
      const url = PREFIX + encodeURIComponent(id);
      if (current) history.replaceState(null, '', url);       // prev/next inside a room
      else { history.pushState(null, '', url); pushed.current = true; }
      return;
    }
    if (!current) return;
    if (pushed.current) { pushed.current = false; history.back(); }
    else history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [id]);
}
