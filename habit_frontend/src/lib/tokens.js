import { local } from "./storage";

// "token" is the name the first version of the app used, so anyone signed in then still is.
const ACCESS = "token";
const REFRESH = "refreshToken";
const SAVED_AT = "tokenSavedAt";

const MARGIN_MS = 30_000;

/** Lifetime from the token itself. The server's clock and this device's may disagree, so only the difference is used. */
function lifetimeOf(token) {
    try {
        const { iat, exp } = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        return (exp - iat) * 1000;
    } catch {
        return NaN;
    }
}

export const tokens = {
    access: () => local.get(ACCESS),
    refresh: () => local.get(REFRESH),
    exist: () => Boolean(local.get(ACCESS) || local.get(REFRESH)),

    /** False if it's unknown: then the request is simply tried, and the server decides. */
    accessHasExpired() {
        const age = Date.now() - Number(local.get(SAVED_AT));
        const lifetime = lifetimeOf(local.get(ACCESS) ?? "");
        return Number(local.get(SAVED_AT)) > 0 && age > lifetime - MARGIN_MS;
    },

    save({ accessToken, refreshToken }) {
        local.set(ACCESS, accessToken);
        if (refreshToken) local.set(REFRESH, refreshToken);
        local.set(SAVED_AT, String(Date.now()));
    },

    clear() {
        [ACCESS, REFRESH, SAVED_AT].forEach(local.remove);
    },
};
