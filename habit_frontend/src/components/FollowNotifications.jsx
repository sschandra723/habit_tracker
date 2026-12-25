import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { checkHere, onMessage } from "../lib/push";
import { useAuth } from "../state/auth";

/** Goes to the habit when its reminder is pressed while the app is already open. */
export default function FollowNotifications() {
    const { api, mode, signOut } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (mode === "account") checkHere(api).catch(() => {}); // it's looked at again the next time the app opens
    }, [api, mode]);

    useEffect(
        () =>
            onMessage("open", ({ url }) => {
                if (mode === "demo") signOut(); // reminders are about their own habits, not the demo's
                navigate(url);
            }),
        [mode, navigate, signOut],
    );

    return null;
}
