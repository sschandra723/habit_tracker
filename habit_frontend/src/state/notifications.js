import { useCallback, useEffect, useState } from "react";
import { allowHere, canNotify, forgetHere, isAllowedHere } from "../lib/push";
import { useAuth } from "./auth";

/**
 * Whether this device shows reminders, looked at again whenever someone comes back to the app,
 * because they may have been to their browser's settings.
 */
export function useNotifications() {
    const { api } = useAuth();
    const [{ can, allowed }, setState] = useState(() => ({ can: canNotify(), allowed: false }));

    const look = useCallback(
        () =>
            isAllowedHere()
                .catch(() => false)
                .then((now) => setState({ can: canNotify(), allowed: now })),
        [],
    );

    useEffect(() => {
        look();
        const again = () => document.visibilityState === "visible" && look();
        document.addEventListener("visibilitychange", again);
        return () => document.removeEventListener("visibilitychange", again);
    }, [look]);

    /** Has to be called while handling a press. */
    const allow = useCallback(() => allowHere(api).finally(look), [api, look]);
    const stop = useCallback(() => {
        forgetHere(api);
        setState({ can: canNotify(), allowed: false });
    }, [api]);

    return { can, allowed, allow, stop };
}

export const WHY_NOT = {
    blocked: "Notifications are blocked for this app on this device. Allow them in your browser's settings for this site, then come back here.",
    install: "On an iPhone or iPad, reminders work once the app is on your Home Screen. Press Share, then Add to Home Screen, and open it from there.",
    no: "This browser can't show notifications. Your calendar can remind you instead.",
};
