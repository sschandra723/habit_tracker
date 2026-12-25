// Notifications on this device. The browser keeps the permission and the address messages go to, and
// the service worker shows them, also when the app is closed.

import { accountStorage } from "./accountStorage";

const ADDRESS = "notificationAddress"; // how the server knows this device, so that signing out can make it forget
const STARTING_MS = 20_000;

const onHomeScreen = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** "yes", "blocked" by the person, "install" for an iPhone that wants the app on its Home Screen first, or "no". */
export function canNotify() {
    const able = import.meta.env.PROD && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!able) return isApple() && !onHomeScreen() ? "install" : "no";
    return Notification.permission === "denied" ? "blocked" : "yes";
}

/** The part of the service worker that knows the address. It isn't there until the worker has been installed. */
const pushManager = () =>
    Promise.race([
        navigator.serviceWorker.ready.then((worker) => worker.pushManager),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Notifications couldn't be set up in this browser.")), STARTING_MS)),
    ]);

const isPermitted = () => canNotify() === "yes" && Notification.permission === "granted";

export async function isAllowedHere() {
    if (!isPermitted() || !accountStorage.getJSON(ADDRESS)) return false;
    return Boolean(await (await pushManager()).getSubscription());
}

const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (character) => character.charCodeAt(0));

async function subscribe(api) {
    const { key } = await api.reminderOptions();
    const manager = await pushManager();
    const options = { userVisibleOnly: true, applicationServerKey: bytes(key) };
    try {
        return await manager.subscribe(options);
    } catch {
        // One made for another server is in the way
        await (await manager.getSubscription())?.unsubscribe();
        return manager.subscribe(options);
    }
}

async function tellServer(api, subscription) {
    const { endpoint, keys } = subscription.toJSON();
    await api.addDevice({ endpoint, p256dh: keys.p256dh, auth: keys.auth });
    accountStorage.setJSON(ADDRESS, endpoint);
}

/**
 * Ask for permission, tell the server where to reach this device, and show a first message.
 * Has to be called while handling a press, or browsers won't ask.
 */
export async function allowHere(api) {
    if ((await Notification.requestPermission()) !== "granted") {
        throw new Error("Your browser wasn't allowed to show notifications.");
    }
    await tellServer(api, await subscribe(api));
    await api.testDevice(accountStorage.getJSON(ADDRESS));
}

/** Browsers now and then give a device a new address, or lose it. Without this, reminders would stop without a word. */
export async function checkHere(api) {
    const known = accountStorage.getJSON(ADDRESS);
    if (!known || !isPermitted()) return;
    const subscription = (await (await pushManager()).getSubscription()) ?? (await subscribe(api));
    if (subscription.endpoint !== known) await tellServer(api, subscription);
}

/** Whatever the server still sends to this address is refused from now on, which makes it forget the address. */
export function stopHere() {
    if (!isPermitted()) return;
    pushManager()
        .then((manager) => manager.getSubscription())
        .then((subscription) => subscription?.unsubscribe())
        .catch(() => {});
}

/** For signing out. Has to start before the tokens are cleared. */
export function forgetHere(api) {
    const known = accountStorage.getJSON(ADDRESS);
    if (!known) return;
    api.forgetDevice(known).catch(() => {});
    accountStorage.remove(ADDRESS);
    stopHere();
}

/** Hear from the service worker: "kept" when a reminder's button saved a day, "open" when one was pressed. */
export function onMessage(type, listener) {
    const hear = ({ data }) => data?.type === type && listener(data);
    navigator.serviceWorker?.addEventListener("message", hear);
    return () => navigator.serviceWorker?.removeEventListener("message", hear);
}
