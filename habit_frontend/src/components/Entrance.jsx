import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { focusHeading, useTitle } from "../lib/arrival";
import { overheadRA } from "../sky/geometry";
import { useAuth } from "../state/auth";
import Brand from "./Brand";
import ServerNotice from "./ServerNotice";
import SkyWindow from "./SkyWindow";
import "./Entrance.css";

/**
 * The pages around signing in: a form, beside the stars that are overhead at this moment.
 * @param notice  what to do while a sleeping server wakes up
 */
export default function Entrance({ title, notice = "You can fill this in while it does.", children }) {
    const { wakeServer } = useAuth();
    const overhead = useMemo(() => ({ ra: overheadRA(), dec: 25, fov: 95 }), []);
    useTitle(title);

    useEffect(() => {
        wakeServer();
    }, [wakeServer]);
    useEffect(focusHeading, [title]);

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={overhead} lit={{}} names />
            <main id="page" className="split__page entrance">
                <Link to="/" className="entrance__brand" aria-label="HabitTracker, home">
                    <Brand />
                </Link>
                <ServerNotice>{notice}</ServerNotice>
                <h1>{title}</h1>
                {children}
            </main>
        </div>
    );
}
