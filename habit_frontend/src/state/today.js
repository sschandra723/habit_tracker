import { useEffect, useState } from "react";
import { todayISO } from "../lib/dates";

/** Today's date, which changes by itself at midnight and when a sleeping tab is opened again. */
export function useToday() {
    const [today, setToday] = useState(todayISO);

    useEffect(() => {
        let timer;
        const check = () => {
            setToday(todayISO());
            clearTimeout(timer);
            const now = new Date();
            const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            timer = setTimeout(check, midnight - now + 500);
        };
        check();
        document.addEventListener("visibilitychange", check);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", check);
        };
    }, []);

    return today;
}
