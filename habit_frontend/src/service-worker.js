// Lets the app open without a connection. The build turns this into /sw.js and fills in the two
// names below; see vite.config.js. The habits themselves are never stored here: they come from the
// server, or from what the app keeps in lib/outbox.js and state/habits.jsx.

const VERSION = "__VERSION__";
const FILES = ["__FILES__"];

/** Hosts differ in the headers they add, and some of those would stop a saved file from being found. */
const savedCopy = (request) => caches.match(request, { ignoreVary: true });

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(VERSION)
            .then((cache) => cache.addAll(FILES))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((names) => Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    const { origin, pathname } = new URL(request.url);
    if (request.method !== "GET" || origin !== self.location.origin) return;

    if (pathname.startsWith("/assets/")) {
        // Their names change whenever their contents do, so a saved one is never out of date
        event.respondWith(savedCopy(request).then((saved) => saved ?? fetch(request)));
    } else {
        // Everything else might have changed, so what's saved is only for when there's no answer
        event.respondWith(fetch(request).catch(() => savedCopy(request.mode === "navigate" ? "/" : request)));
    }
});
