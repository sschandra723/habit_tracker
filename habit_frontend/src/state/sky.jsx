import { createContext, use, useEffect, useRef, useState } from "react";
import { SkyEngine } from "../sky/engine";
import { useTheme } from "./theme";

const SkyContext = createContext(null);

/**
 * One sky behind the whole app. Pages open windows onto it with <SkyWindow>, so going from one
 * page to another turns the camera instead of starting a new picture.
 */
export function SkyProvider({ children }) {
    const canvas = useRef(null);
    const [engine, setEngine] = useState(null);
    const { theme } = useTheme();

    useEffect(() => {
        const element = canvas.current;
        if (!element.getContext("2d")) return undefined; // without a canvas the app still works, just with no sky

        const sky = new SkyEngine(element);
        sky.resize();
        const size = new ResizeObserver(() => sky.resize());
        size.observe(element);

        const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const applyMotion = () => {
            sky.still = lessMotion.matches;
            sky.wake();
        };
        applyMotion();
        lessMotion.addEventListener("change", applyMotion);

        // The colours follow the clock, slowly
        const clock = setInterval(() => sky.setTheme(sky.theme), 5 * 60_000);

        const lean = (event) => {
            if (event.pointerType === "mouse") sky.leanTowards((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
        };
        window.addEventListener("pointermove", lean, { passive: true });

        setEngine(sky);
        return () => {
            clearInterval(clock);
            size.disconnect();
            lessMotion.removeEventListener("change", applyMotion);
            window.removeEventListener("pointermove", lean);
            sky.destroy();
        };
    }, []);

    useEffect(() => engine?.setTheme(theme), [engine, theme]);

    return (
        <SkyContext value={engine}>
            <canvas ref={canvas} className="sky" aria-hidden="true" />
            {children}
        </SkyContext>
    );
}

/** The engine, or null until it's running. */
export const useSky = () => use(SkyContext);
