
const CACHE_NAME = "upcode-pwa-v3";

const APP_SHELL = [
    "./",
    "./index.html",
    "./manifest.webmanifest",
    "./profile.png",
    "./gmail.svg",
    "./github.svg",
    "./linkedin.svg",
    "./icons/icon-192.png",
    "./icons/icon-512.png"
];

// Install service worker and cache the app shell
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

// Remove old caches when a new version activates
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames
                    .filter(name => name.startsWith("upcode-pwa-") && name !== CACHE_NAME)
                    .map(name => caches.delete(name))
            );
        }).then(() => self.clients.claim())
    );
});

// Serve cached files when available
self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    // Only handle requests from this app's origin
    if (url.origin !== self.location.origin) return;

    // Do not cache API requests
    if (url.pathname.includes("/chat")) return;

    if (request.method !== "GET") return;

    event.respondWith(
        caches.match(request).then(cachedResponse => {
            if (cachedResponse) {
                return cachedResponse;
            }

            return fetch(request).then(response => {
                if (
                    response &&
                    response.status === 200 &&
                    response.type === "basic"
                ) {
                    const responseClone = response.clone();

                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(request, responseClone);
                    });
                }

                return response;
            });
        })
    );
});
