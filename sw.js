/* =====================================================================
   DGS PULSE v3.0 — Service Worker (Offline-First PWA Cache)
   Strategies:
   - Install: Promise.allSettled resilient precaching (core + assets)
   - Navigation (HTML): Network-first with offline index.html fallback
   - JS / CSS / JSON: Stale-while-revalidate (instant + background update)
   - Images / SVG / Icons / Fonts: Cache-first with network populate
===================================================================== */

const CACHE_PREFIX = 'dgs-pulse-';
const CACHE_VERSION = 'v3.0.0';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './dgs_2026_taban.js',
  './targets.js',
  './app.js'
];

const OPTIONAL_ASSETS = [
  './assets/emblem.svg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

const ALL_PRECACHE_ASSETS = [...CORE_ASSETS, ...OPTIONAL_ASSETS];

const STATIC_MEDIA_EXT = /\.(?:svg|png|jpe?g|webp|gif|ico|woff2?|ttf)$/i;
const APP_CODE_EXT = /\.(?:js|mjs|css|json|webmanifest)$/i;

/* ===================================================================
   INSTALL — Resilient Precaching via Promise.allSettled
=================================================================== */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      const results = await Promise.allSettled(
        ALL_PRECACHE_ASSETS.map(async (assetUrl) => {
          const request = new Request(assetUrl, { cache: 'reload' });
          const response = await fetch(request);

          if (!response || !response.ok) {
            throw new Error(
              `Önbelleğe alınamadı (${response ? response.status : 'NO_RESPONSE'}): ${assetUrl}`
            );
          }

          await cache.put(assetUrl, response.clone());
          return assetUrl;
        })
      );

      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0) {
        failed.forEach((entry) => {
          console.warn('[DGS Pulse SW]', entry.reason && entry.reason.message ? entry.reason.message : entry.reason);
        });
      }

      await self.skipWaiting();
    })()
  );
});

/* ===================================================================
   ACTIVATE — Cleanup Old DGS Pulse Caches & Claim Clients
=================================================================== */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys.map((key) => {
          if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve(false);
        })
      );

      await self.clients.claim();
    })()
  );
});

/* ===================================================================
   FETCH HELPERS
=================================================================== */
function isCacheableResponse(response) {
  return Boolean(response && response.ok && (response.type === 'basic' || response.type === 'default'));
}

async function offlineHtmlFallback() {
  const cachedIndex = await caches.match('./index.html', { ignoreSearch: true });
  if (cachedIndex) return cachedIndex;

  const cachedRoot = await caches.match('./', { ignoreSearch: true });
  if (cachedRoot) return cachedRoot;

  return new Response(
    '<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DGS Pulse — Çevrimdışı</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#040B09;color:#ECFDF5;font-family:system-ui,sans-serif;text-align:center;padding:24px}h1{font-size:20px;margin:0 0 8px;color:#34D399}p{font-size:14px;color:#A7F3D0;max-width:340px;margin:0}</style></head><body><div><h1>Çevrimdışı Görünüm</h1><p>DGS Pulse önbelleği henüz hazır değil. İnternet bağlantısını kontrol edip sayfayı yeniden yükle.</p></div></body></html>',
    {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    }
  );
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
      await cache.put('./index.html', response.clone());
    }
    return response;
  } catch (err) {
    const cachedExact = await caches.match(request, { ignoreSearch: true });
    if (cachedExact) return cachedExact;
    return offlineHtmlFallback();
  }
}

function staleWhileRevalidate(request, event) {
  const updatePromise = fetch(request)
    .then(async (networkResponse) => {
      if (isCacheableResponse(networkResponse)) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    })
    .catch(() => null);

  return caches.match(request, { ignoreSearch: true }).then((cachedResponse) => {
    if (cachedResponse) {
      event.waitUntil(updatePromise);
      return cachedResponse;
    }

    return updatePromise.then((networkResponse) => {
      if (networkResponse) return networkResponse;
      return new Response('Kaynak çevrimdışı kullanılamıyor.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    });
  });
}

async function cacheFirst(request) {
  const cachedResponse = await caches.match(request, { ignoreSearch: true });
  if (cachedResponse) return cachedResponse;

  try {
    const networkResponse = await fetch(request);
    if (isCacheableResponse(networkResponse)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (err) {
    return new Response('', { status: 404, statusText: 'Offline' });
  }
}

/* ===================================================================
   FETCH ROUTER
=================================================================== */
self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  // HTML sayfa gezinmeleri: Ağ öncelikli + çevrimdışı index.html yedeği
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Uygulama çekirdek dosyaları ve veri seti: Anında önbellek + arka planda güncelleme
  if (APP_CODE_EXT.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, event));
    return;
  }

  // İkonlar, SVG, görseller ve fontlar: Önbellek öncelikli
  if (STATIC_MEDIA_EXT.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Diğer aynı-köken GET istekleri
  event.respondWith(staleWhileRevalidate(request, event));
});

/* ===================================================================
   MESSAGES & NOTIFICATION CLICK
=================================================================== */
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: CACHE_VERSION, cacheName: CACHE_NAME });
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./');
      }
      return undefined;
    })
  );
});
