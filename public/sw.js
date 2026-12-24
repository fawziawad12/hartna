// Some Android browsers only offer to install a site that has a service worker. This one stores NOTHING:
// every visit loads the published version, so an installed copy can't get stuck on an old one.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#120c08;color:#fff6e6;font:18px system-ui"><p>ما في إنترنت 📡</p><button onclick="location.reload()" style="font:inherit;padding:10px 24px;border:0;border-radius:99px;background:#ffc56e">جرّب كمان مرة</button>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        ),
    ),
  );
});
