// Phone browser helpers: leaving Instagram's own browser, and keeping a copy of the site that somebody added
// to the home screen up to date. The site itself doesn't offer to install (FAWZI took the button off, 2026-12-24).
const ua = navigator.userAgent;
const android = /Android/i.test(ua);
const inInstagram = /Instagram/i.test(ua);
export const inApp = inInstagram || /FBAN|FBAV|FB_IAB|Barcelona|musical_ly|BytedanceWebview|TikTok|Snapchat/i.test(ua) || (android && /; wv\)/.test(ua));

// Leaves the in-app browser. None of these addresses reports back, so the menu step is always written under the button.
export function openInBrowser(query) {
  const url = `${location.origin}${location.pathname}?${query}`;
  if (android) {
    const intent = (pkg) => `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;action=android.intent.action.VIEW;${pkg}end`;
    location.href = intent('package=com.android.chrome;');
    // still here: no Chrome on this phone, so any browser will do
    setTimeout(() => document.visibilityState === 'visible' && (location.href = intent('')), 1800);
  } else if (inInstagram) location.href = `instagram://extbrowser/?url=${encodeURIComponent(url)}`;
  else location.href = url.replace(/^https/, 'x-safari-https');
}

// Phones keep an installed site in memory for days. When it comes back to the screen, compare it with the
// published page and reload if there is a newer version, but never under an open panel.
export function keepInstalledCopyFresh() {
  if (!matchMedia('(display-mode: standalone)').matches && navigator.standalone !== true) return;
  const files = [...document.querySelectorAll('script[src*="assets/"], link[href*="assets/"]')].map((n) => (n.src || n.href).split('/').pop());
  let waiting = null;
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || waiting) return;
    try {
      const res = await fetch('./', { cache: 'no-store' });
      const html = await res.text();
      if (!res.ok || !html.includes('assets/') || files.every((f) => html.includes(f))) return;
    } catch {
      return; // offline: keep what we have
    }
    const reload = () => document.querySelector('#hud > .show:not(#toast):not(#card)') || location.reload();
    waiting ||= setInterval(reload, 3000);
    reload();
  });
}
