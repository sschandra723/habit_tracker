// What this device remembers about whoever is signed in. Nothing can be added once they've signed
// out, so an answer that arrives a moment too late doesn't leave anything behind.

import { local } from "./storage";
import { tokens } from "./tokens";

const KEYS = ["user", "habits", "unsavedDays", "notificationAddress"];

export const accountStorage = {
    getJSON: (key) => local.getJSON(key),
    setJSON: (key, value) => tokens.exist() && local.setJSON(key, value),
    remove: (key) => local.remove(key),
    clear: () => KEYS.forEach(local.remove),
};
