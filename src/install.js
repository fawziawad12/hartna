// "Install" puts the site's icon on the phone's home screen, opened full screen (see public/manifest.webmanifest).
//
// - Instagram's own browser can't install anything: there the button first opens the page in the phone's browser.
// - Android: Chrome gives us its install window through `beforeinstallprompt`. Until it does, we show the menu step.
// - iPhone: only the person can do it, from the share menu, whose place depends on the Safari version.
const ua = navigator.userAgent;
const android = /Android/i.test(ua);
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const inInstagram = /Instagram/i.test(ua);
export const inApp = inInstagram || /FBAN|FBAV|FB_IAB|Barcelona|musical_ly|BytedanceWebview|TikTok|Snapchat/i.test(ua) || (android && /; wv\)/.test(ua));
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const shareIcon = '<svg class="share" viewBox="0 0 24 24" aria-label="مشاركة"><path d="M12 15V3m-4 4 4-4 4 4M8 10H6v11h12V10h-2"/></svg>';

// Leaves the in-app browser. None of these addresses reports back, so the menu step is always written under the button.
export function openInBrowser(query = 'app=1') {
  const url = `${location.origin}${location.pathname}?${query}`;
  if (android) {
    const intent = (pkg) => `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;action=android.intent.action.VIEW;${pkg}end`;
    location.href = intent('package=com.android.chrome;');
    // still here: no Chrome on this phone, so any browser will do
    setTimeout(() => document.visibilityState === 'visible' && (location.href = intent('')), 1800);
  } else if (inInstagram) location.href = `instagram://extbrowser/?url=${encodeURIComponent(url)}`;
  else location.href = url.replace(/^https/, 'x-safari-https');
}

function iphoneSteps() {
  const add = '«إضافة إلى الشاشة الرئيسية»<small>Add to Home Screen</small>';
  const more = `${shareIcon} «مشاركة»، بعدها «عرض المزيد»`;
  // Safari writes its real version here; the "iPhone OS" number is frozen since iOS 26
  const safari = Number(ua.match(/Version\/(\d+)/)?.[1]);
  if (/CriOS/.test(ua)) return [`اضغط ${shareIcon} جنب العنوان`, add];
  if (safari >= 27) return ['اضغط <b>≡</b> جنب العنوان', more, add];
  if (safari >= 26) return ['اضغط <b>•••</b> جنب العنوان', more, add];
  return [`اضغط ${shareIcon} «مشاركة»`, add];
}

// The installed copy on an iPhone, and the browser outside Instagram, don't know who is logged in here.
function loginNote({ me, pending }) {
  if (!inApp && !ios) return '';
  if (pending) return '<p class="note">⏳ استنّى يجهز حسابك هون أول، وبعدها نزّله.</p>';
  if (me && !me.hasPassword) return '<p class="note">🔑 حط كلمة سر أول، عشان تدخل فيها بالتطبيق. <button class="ghost" id="app-pw">حسابي</button></p>';
  if (me) return '<p class="note">🔑 ادخل بالتطبيق بكلمة السر تبعتك.</p>';
  return '';
}

export function setupInstall({ closePanels, openAccount, account, autoOpen }) {
  const $ = (id) => document.getElementById(id);
  if (installed) {
    reloadWhenOutdated();
    return;
  }
  if (!android && !ios) return;

  let prompt = null;
  const steps = (list) => `<ol>${list.map((s) => `<li><span>${s}</span></li>`).join('')}</ol>`;
  const install = async () => {
    const p = prompt;
    prompt = null; // the browser allows each one only once
    p.prompt();
    if ((await p.userChoice).outcome === 'accepted') {
      closePanels();
      $('btn-app').hidden = true;
    } else render();
  };
  const render = () => {
    let html;
    if (inApp) html = `<button class="gold" id="app-go">🌐 افتح بالمتصفح</button><p class="muted">ما فتح؟ اضغط <b>•••</b> فوق، واختار «فتح في متصفح خارجي».</p>`;
    else if (prompt) html = '<button class="gold" id="app-go">📲 نزّل</button>';
    else if (android) html = steps(['اضغط <b>⋮</b> فوق', '«إضافة إلى الشاشة الرئيسية»<small>Add to Home screen</small>']);
    else html = steps(iphoneSteps());
    $('app-body').innerHTML = loginNote(account()) + html;
    if ($('app-go')) $('app-go').onclick = inApp ? () => openInBrowser() : install;
    if ($('app-pw')) $('app-pw').onclick = openAccount;
  };
  const open = () => {
    closePanels('app');
    render();
    $('app').classList.add('show');
  };

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // no banner on its own: only when somebody taps the button
    prompt = e;
    if ($('app').classList.contains('show')) render();
  });
  $('btn-app').hidden = false;
  $('btn-app').onclick = () => {
    if ($('app').classList.contains('show')) closePanels();
    else if (prompt) install();
    else open();
  };
  $('app-close').onclick = () => closePanels();
  if (autoOpen) open();
}

// Phones keep an installed site in memory for days. When it comes back to the screen, compare it with the
// published page and reload if there is a newer version, but never under an open panel.
function reloadWhenOutdated() {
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
