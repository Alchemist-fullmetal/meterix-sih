const CACHE = 'meterix-fullstack-v1-6-static-1';
const STATIC = [
  '/', '/index.html', '/manifest.webmanifest', '/icons/meterix-192.png', '/icons/meterix-512.png',
  '/assets/generated/hero-india-gate.webp',
  '/assets/generated/precision-scale.webp',
  '/assets/generated/market-weighing.webp',
  '/assets/generated/fuel-dispenser.webp',
  '/assets/generated/weighbridge.webp',
  '/assets/generated/officer-inspection.webp',
  '/assets/generated/lab-weights.webp',
  '/assets/generated/digital-verification.webp',
  '/assets/generated/certificate.webp',
  '/assets/generated/roles-india-gate.webp'
];
self.addEventListener('install', (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(STATIC)).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(request).then((response) => {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
    return response;
  }).catch(() => caches.match(request).then((hit) => hit || caches.match('/index.html'))));
});
