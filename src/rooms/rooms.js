// The three rooms that open over the page: driving the robot, taking it apart,
// and the museum in half a minute. Each has an address of its own, so it can be
// linked to (…/#30-seconds on a CV) and Back closes it.
const ADDRESS = { drive: '#drive', parts: '#take-apart', quick: '#30-seconds' };
const EVENT = 'museum:room';

export const roomInAddress = () => Object.keys(ADDRESS).find((k) => ADDRESS[k] === window.location.hash) ?? null;
export const enterRoom = (name) => window.dispatchEvent(new CustomEvent(EVENT, { detail: name }));

/** Calls show(name | null) as rooms open and close; returns { leave, off }. */
export function watchRooms(show) {
  let pushed = false;
  const here = () => window.location.pathname + window.location.search;
  const open = (e) => {
    const name = e.detail;
    // From one room to another, Back still leads to the museum.
    if (roomInAddress()) history.replaceState(null, '', ADDRESS[name]);
    else {
      history.pushState(null, '', ADDRESS[name]);
      pushed = true;
    }
    show(name);
  };
  const sync = () => {
    const name = roomInAddress();
    if (!name) pushed = false;
    show(name);
  };
  window.addEventListener(EVENT, open);
  window.addEventListener('popstate', sync);
  window.addEventListener('hashchange', sync);
  return {
    /** onwards: something else opens next, so the address is only cleared. */
    leave(onwards = false) {
      if (roomInAddress()) {
        if (pushed && !onwards) history.back();
        else history.replaceState(null, '', here());
      }
      pushed = false;
      show(null);
    },
    off() {
      window.removeEventListener(EVENT, open);
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    },
  };
}
