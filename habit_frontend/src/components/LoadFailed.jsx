import { useMemo } from "react";
import { overheadRA } from "../sky/geometry";
import { useHabits } from "../state/habits";
import SkyWindow from "./SkyWindow";

/** Stands in for any page that can't do its job without the habits. */
export default function LoadFailed() {
    const { problem, retry } = useHabits();
    const overhead = useMemo(() => ({ ra: overheadRA(), dec: 20, fov: 95 }), []);
    return (
        <div className="split">
            <SkyWindow className="split__sky" look={overhead} lit={{}} names />
            <main id="page" className="split__page">
                <h1>Your habits didn't load</h1>
                <p className="page-note">{problem}</p>
                <button type="button" className="button button--main" onClick={retry}>
                    Try again
                </button>
            </main>
        </div>
    );
}
