const CACHE = 'blurn';

addEventListener('install', () => skipWaiting());
addEventListener('activate', (event) => event.waitUntil(clients.claim()));

addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'GET' && request.url.startsWith(registration.scope)) event.respondWith(networkFirst(event));
});

async function networkFirst(event) {
  try {
    const response = await fetch(event.request);
    if (response.status === 200) event.waitUntil(store(event.request, response.clone()));
    return response;
  } catch (error) {
    const saved = await caches.match(event.request, { cacheName: CACHE, ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}

async function store(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
}
