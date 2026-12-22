// TIT-TAR THE TORTA HUNTER service worker: play offline after the first visit.
// Hashed /assets files are cached forever; the page and other files stay fresh.
const CACHE = 'tittar-shell-v8'
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/images/tit-tar.jpg', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE).catch(() => undefined))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

function putInCache(request, response) {
  if (!response || !response.ok) return
  const copy = response.clone()
  caches.open(CACHE).then((cache) => cache.put(request, copy))
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // API calls (leaderboard) always go to the server.
  if (url.pathname.startsWith('/api/')) return

  // The page itself: network first, so a new release shows up at once; cache when offline.
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          putInCache(request, response)
          return response
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('/index.html'))),
    )
    return
  }

  // Hashed build files never change, so serve them from the cache first.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            putInCache(request, response)
            return response
          }),
      ),
    )
    return
  }

  // Images, audio and the rest: show the cached copy and refresh it in the background.
  event.respondWith(
    caches.match(request).then((hit) => {
      const fresh = fetch(request)
        .then((response) => {
          putInCache(request, response)
          return response
        })
        .catch(() => hit)
      return hit || fresh
    }),
  )
})
