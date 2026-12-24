import { lazy } from "react";
import { session } from "./lib/storage";

const KEY = "reloadedAt";
const NOT_AGAIN_FOR_MS = 60_000;
const loaders = [];

/**
 * A page that isn't part of the first download.
 *
 * A tab left open while a new version goes live asks for the old version's files, which are gone by
 * then. Reloading gets the new version. It never reloads twice in a row, in case something else is wrong.
 */
export function lazyPage(load) {
    loaders.push(load);
    return lazy(() =>
        load().catch((error) => {
            const justReloaded = Date.now() - Number(session.get(KEY)) < NOT_AGAIN_FOR_MS;
            if (justReloaded || !navigator.onLine) throw error;
            session.set(KEY, String(Date.now()));
            window.location.reload();
            return new Promise(() => {}); // nothing to show until the browser has reloaded
        }),
    );
}

/** Fetches the other pages while the first one is being read, so opening them is instant, even offline. */
export function fetchOtherPages() {
    const whenIdle = window.requestIdleCallback ?? ((run) => setTimeout(run, 2000));
    whenIdle(() => loaders.forEach((load) => load().catch(() => {})));
}
