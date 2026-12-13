const CACHE_NAME = "upcode-pwa-v11";

const APP_SHELL = [
    "./",
    "./index.html",
    "./app.js",
    "./manifest.webmanifest",
    "./profile.png",
    "./gmail.svg",
    "./github.svg",
    "./linkedin.svg",
    "./icons/upcode-app-icon.svg",
    "./icons/upcode-mark.svg",
    "./favicon-32.png",
    "./favicon-64.png"
];

// Install the new app shell without taking control until activation.
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

// Remove only caches belonging to this app.
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(cacheNames => Promise.all(
            cacheNames
                .filter(name => name.startsWith("upcode-pwa-") && name !== CACHE_NAME)
                .map(name => caches.delete(name))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    // Never intercept cross-origin requests or non-GET requests.
    if (url.origin !== self.location.origin || request.method !== "GET") {
        return;
    }

    // Always try the network first for page navigations so users receive
    // the latest frontend after a deployment. Fall back to the cached shell
    // when offline.
    if (request.mode === "navigate") {
        event.respondWith(
            fetch(request)
                .then(response => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then(cache => {
                            cache.put("./index.html", copy);
                        });
                    }
                    return response;
                })
                .catch(async () => {
                    const cachedPage = await caches.match("./index.html");
                    return cachedPage || Response.error();
                })
        );
        return;
    }

    // Keep static assets cache-first, updating the cache in the background
    // when a newer successful response is available.
    event.respondWith(
        caches.match(request).then(cachedResponse => {
            const networkUpdate = fetch(request).then(response => {
                if (response && response.ok && response.type === "basic") {
                    const copy = response.clone();
                    caches.open(CACHE_NAME)
                        .then(cache => cache.put(request, copy))
                        .catch(error => console.warn("Cache update failed:", error));
                }
                return response;
            }).catch(error => {
                if (cachedResponse) return cachedResponse;
                throw error;
            });

            return cachedResponse || networkUpdate;
        })
    );
});
