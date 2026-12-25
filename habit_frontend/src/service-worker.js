// Lets the app open without a connection, and shows reminders. The build turns this into /sw.js and
// fills in the two names below; see vite.config.js. The habits themselves are never stored here: they
// come from the server, or from what the app keeps in lib/outbox.js and state/habits.jsx.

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

// ── Reminders ────────────────────────────────────────────────────────────

const LOOKS = { icon: "/icon-192.png", badge: "/badge.png" };
const NOT_SAVED = "That couldn't be saved. Press here to keep it in the app.";
const TRIES = 15; // a server that's asleep takes a minute or two to start
const BETWEEN_TRIES_MS = 5_000;
const ANSWER_SHOWN_MS = 5_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const openPages = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
    const message = event.data.json();
    const { title, body, tag, keepLabel } = message;
    event.waitUntil(
        self.registration.showNotification(title, {
            ...LOOKS,
            body,
            tag,
            renotify: true, // even if yesterday's is still there
            actions: keepLabel ? [{ action: "keep", title: keepLabel }] : [],
            data: message,
        }),
    );
});

self.addEventListener("notificationclick", (event) => {
    const { action, notification } = event;
    notification.close();
    event.waitUntil(action === "keep" ? keep(notification.data) : open(notification.data.url));
});

/** Go to the habit, in the app that's already open if there is one. */
async function open(url) {
    const [page] = await openPages();
    if (!page) return self.clients.openWindow(url);
    await page.focus();
    return page.postMessage({ type: "open", url });
}

/** The button on a reminder: keep the day without opening the app, and say briefly how it went. */
async function keep({ title, url, tag, keepAt, keepToken }) {
    const say = (body) => self.registration.showNotification(title, { ...LOOKS, body, tag, silent: true, data: { url } });
    try {
        await say((await saved(keepAt, keepToken)).message);
    } catch {
        await say(NOT_SAVED);
        return;
    }
    (await openPages()).forEach((page) => page.postMessage({ type: "kept" }));
    await wait(ANSWER_SHOWN_MS);
    (await self.registration.getNotifications({ tag })).forEach((shown) => shown.close());
}

/** Until the server is up it's only asked how it is, so that nothing can be saved twice. */
async function saved(address, token) {
    const health = new URL("/api/health", address);
    for (let tries = 1; ; tries++) {
        const isUp = await fetch(health, { signal: AbortSignal.timeout(20_000) }).then((answer) => answer.ok, () => false);
        if (isUp) break;
        if (tries === TRIES) throw new Error("The server didn't wake up");
        await wait(BETWEEN_TRIES_MS);
    }
    const answer = await fetch(address, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    if (!answer.ok) throw new Error(`The server said ${answer.status}`);
    return answer.json();
}
