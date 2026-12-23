const CACHE_NAME = 'krikbuzz-shell-v1';
const SHELL_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => { })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.pathname.startsWith('/ws') || url.pathname.startsWith('/api/auth')) return;

  if (request.mode === 'navigate' || url.pathname.startsWith('/api/matches')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => { });
          }
          return res;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('/index.html')))
    );
    return;
  }

  event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});

self.addEventListener("push", (event) => {
  console.log("PUSH EVENT RECEIVED");

  let data = {};

  if (event.data) {
    const message = event.data.text();

    try {
      data = JSON.parse(message);
    } catch {
      data = {
        title: "Krikbuzz Live",
        body: message || "New match update!"
      };
    }
  }

  event.waitUntil(
    self.registration.showNotification(
      data.title || "Krikbuzz Live",
      {
        body: data.body || "New match update!",
        icon: "/icon-192.png"
      }
    ).then(() => {
      console.log("NOTIFICATION DISPLAYED");
    }).catch((error) => {
      console.error("NOTIFICATION ERROR:", error);
    })
  );
});