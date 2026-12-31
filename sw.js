/* Vetora service worker: keeps the app openable with no internet */
const CACHE = 'vetora-shell-v186';
const SCOPE = self.registration.scope;
const SHELL = ['', 'index.html', 'offline.js', 'ui/bottom-stack.js', 'ui/credit-footer.js', 'ui/type-scale.js', 'ui/clinic-device.js', 'ui/pin-recovery.js', 'ui/staff-signin.js', 'ui/workspace-gate.js', 'ui/cloud-session.js', 'ui/clinic-binding.js', 'ui/staff-gate.js', 'ui/wa-templates.js', 'ui/visit-owner.js', 'ui/barcode.js', 'ui/shift-window.js', 'ui/client-link.js', 'ui/clients-core.js', 'ui/visit-images.js', 'ui/case-flow.js', 'ui/client-view.js', 'ui/client-page-config.js', 'client.html', 'ui/first-run.js',
    'ui/expiry-panel.js', 'ui/wa-link.js', 'ui/accounts.js', 'ui/roles.js', 'ui/audit-export.js', 'ui/due-reminders.js', 'ui/period-lock.js', 'ui/report-export.js', 'ui/readonly-mode.js', 'ui/role-chip.js', 'ui/payments-migration.js', 'ui/restore.js', 'ui/pet-species.js', 'ui/subscriptions.js', 'ui/support.js', 'ui/backup-status.js', 'ui/theme.css', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png'].map(p => new URL(p, SCOPE).href);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(async (u) => {
      try { await c.add(new Request(u, { cache: 'reload' })); } catch (err) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  // never touch the cloud database / realtime traffic
  if (/supabase\.(co|in)$/.test(url.hostname) || url.hostname.endsWith('.supabase.co')) return;
  if (req.url.indexOf('/rest/v1/') !== -1) return;

  const isFont = /(^|\.)fonts\.googleapis\.com$/.test(url.hostname) || /(^|\.)fonts\.gstatic\.com$/.test(url.hostname);

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          const cp = fresh.clone();
          /* only the app itself owns the index.html key: opening client.html (or any other page)
             must not leave the customer page where the cashier should open offline */
          const appPath = new URL(SCOPE).pathname;
          const isApp = url.pathname === appPath || url.pathname === appPath + 'index.html' || url.pathname === '/';
          caches.open(CACHE).then(c => c.put(isApp ? new URL('index.html', SCOPE).href : req, cp)).catch(() => {});
        }
        return fresh;
      } catch (e) {
        const c = await caches.open(CACHE);
        return (await c.match(req)) || (await c.match(new URL('index.html', SCOPE).href)) || (await c.match(SCOPE)) ||
          new Response('<h1 dir="rtl">مفيش نت ومفيش نسخة محفوظة</h1>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  if (url.origin === self.location.origin || isFont) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: false });
      if (hit) {
        fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => {}); }).catch(() => {});
        return hit;
      }
      try {
        const fresh = await fetch(req);
        if (fresh && (fresh.ok || fresh.type === 'opaque')) c.put(req, fresh.clone()).catch(() => {});
        return fresh;
      } catch (e) {
        const alt = await c.match(req, { ignoreSearch: true });
        if (alt) return alt;
        throw e;
      }
    })());
  }
});
