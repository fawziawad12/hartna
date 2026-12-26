// How much the 3D view may ask of this device. Phones close a page that uses too much memory, and Instagram's own
// browser then shows an empty white page (two residents reported it on 2026-12-26).
//   0 computers: everything
//   1 phones and tablets: smaller shadow and sign pictures
//   2 a phone where the page died before: no shadows, no glow
const DEAD_AFTER = 45e3; // a page that is on the screen this long has loaded for good
const REMEMBER = 14 * 864e5;
const store = {
  get: (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} },
};
const phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
const forced = new URLSearchParams(location.search).get('light'); // ?light=0, 1 or 2 to look at one of them

if (phone && store.get('hartna_loading')) store.set('hartna_light', Date.now()); // the last visit never said goodbye
export const LIGHT = forced !== null ? Number(forced) || 0 : !phone ? 0 : Date.now() - store.get('hartna_light') < REMEMBER ? 2 : 1;

if (phone) {
  const fine = () => store.set('hartna_loading', 0);
  const loading = () => {
    store.set('hartna_loading', Date.now());
    setTimeout(fine, DEAD_AFTER);
  };
  if (document.visibilityState === 'visible') loading();
  // leaving the page is not dying
  addEventListener('pagehide', fine);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && fine());
}

// The phone took the graphics memory away: start again with the lightest view, once.
export function restartIfLost(canvas) {
  canvas.addEventListener('webglcontextlost', () => {
    if (!phone || LIGHT === 2 || document.visibilityState !== 'visible') return;
    store.set('hartna_light', Date.now());
    location.reload();
  });
}
