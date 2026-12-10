// Service worker: guarda o app para abrir sem internet.
const CACHE = 'paulinho-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/index.html', '/manifest.webmanifest', '/icon.svg'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // Supabase etc.: direto na rede

  // páginas: tenta a rede, se cair usa o cache
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copia = r.clone()
          caches.open(CACHE).then((c) => c.put('/index.html', copia))
          return r
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  // arquivos (js/css/ícones): cache primeiro, atualiza em segundo plano
  e.respondWith(
    caches.match(req).then((cache) => {
      const rede = fetch(req)
        .then((r) => {
          if (r.ok) {
            const copia = r.clone()
            caches.open(CACHE).then((c) => c.put(req, copia))
          }
          return r
        })
        .catch(() => cache)
      return cache || rede
    }),
  )
})
