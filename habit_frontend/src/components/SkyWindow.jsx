import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { constellation, describeStar } from "../sky/constellations";
import { shortDate } from "../lib/dates";
import { useSky } from "../state/sky";
import "./SkyWindow.css";

/**
 * The part of the unscrolled screen a window wants its constellation in: the window without its
 * padding, which leaves room for words and buttons. The sky itself never scrolls.
 */
function frameOf(element) {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const [top, right, bottom, left] = ["Top", "Right", "Bottom", "Left"].map((side) => parseFloat(style[`padding${side}`]));
    const pinned = ["fixed", "sticky"].includes(style.position);
    return {
        x: box.left + left,
        y: box.top + (pinned ? 0 : window.scrollY) + top,
        width: Math.max(40, box.width - left - right),
        height: Math.max(40, box.height - top - bottom),
    };
}

/**
 * A window onto the sky behind the app.
 *
 * @param look     what to face: { name } of a constellation, or { ra, dec, fov }
 * @param focus    constellation to draw in full, with the stars still to come
 * @param lit      stars lit in each constellation, by name
 * @param names    label every constellation
 * @param dates    the days that lit the focused constellation's stars, for the notes on them
 * @param explore  let people drag and zoom
 * @param onPick   (name) => void, called when a constellation is clicked while exploring
 */
export default function SkyWindow({ look, focus = null, lit, names = false, dates = [], explore = false, onPick, className = "", label, children }) {
    const sky = useSky();
    const element = useRef(null);
    const [note, setNote] = useState(null);
    const { name, ra, dec, fov, room } = look;

    useLayoutEffect(() => sky?.open(), [sky]);

    // Compared by content, because a new object is made on every render
    const litKey = JSON.stringify(lit);
    useEffect(() => {
        sky?.setScene({ focus, lit: JSON.parse(litKey), names });
    }, [sky, focus, litKey, names]);

    useEffect(() => {
        sky?.lookAt(name ? { name, room } : { ra, dec, fov }, frameOf(element.current));
    }, [sky, name, room, ra, dec, fov]);

    useEffect(() => {
        if (!sky) return undefined;
        const node = element.current; // the ref is emptied before the observer stops
        const size = new ResizeObserver(() => {
            sky.resize();
            if (node.isConnected) sky.setFrame(frameOf(node));
        });
        size.observe(node);
        return () => size.disconnect();
    }, [sky]);

    useExploring(element, sky, explore, onPick);

    // After a tap the note stays up, until the next tap somewhere else or a scroll
    useEffect(() => {
        if (!note) return undefined;
        const close = () => setNote(null);
        const closeOutside = (event) => element.current?.contains(event.target) || close();
        window.addEventListener("scroll", close, { passive: true });
        window.addEventListener("pointerdown", closeOutside);
        return () => {
            window.removeEventListener("scroll", close);
            window.removeEventListener("pointerdown", closeOutside);
        };
    }, [note]);

    const showNote = (event) => {
        const star = sky?.starAt(event.clientX, event.clientY);
        setNote(star ? { ...star, name: focus } : null);
    };

    return (
        <div
            ref={element}
            className={`sky-window ${explore ? "sky-window--explore" : ""} ${className}`}
            onPointerMove={showNote}
            onPointerDown={showNote}
            onPointerLeave={(event) => event.pointerType === "mouse" && setNote(null)}
            tabIndex={explore ? 0 : undefined}
            role={explore ? "application" : children ? "region" : undefined}
            aria-label={label ?? (children ? "The sky" : undefined)}
        >
            {children}
            {note && note.name === focus && <StarNote {...note} lit={lit[focus] ?? 0} date={dates[note.index]} />}
        </div>
    );
}

function StarNote({ name, index, x, y, lit, date }) {
    const star = constellation(name).stars[index];
    const day = index + 1;
    return (
        <div className={`star-note ${x > window.innerWidth - 260 ? "star-note--left" : ""}`} style={{ left: x, top: y }}>
            <strong>{star.name}</strong>
            <p>{index < lit ? (date ? `Lit on ${shortDate(date)}` : `Lit on day ${day}`) : index === lit ? "Next to light" : `Lights on day ${day}`}</p>
            <p>{describeStar(name, index)}</p>
        </div>
    );
}

/** Dragging, flicking, pinching, scrolling and arrow keys. */
function useExploring(element, sky, enabled, onPick) {
    const pick = useRef(onPick);
    useEffect(() => {
        pick.current = onPick;
    }, [onPick]);

    useEffect(() => {
        if (!enabled || !sky) return undefined;
        const target = element.current;
        const pointers = new Map();
        let moved = 0;
        let last = null;
        let spread = 0;

        const middle = () => {
            const all = [...pointers.values()];
            return { x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length };
        };
        const spreadOf = () => {
            const [a, b] = pointers.values();
            return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
        };

        const down = (event) => {
            if (event.target.closest("button, a")) return;
            sky.stopGlide();
            target.setPointerCapture(event.pointerId);
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pointers.size === 1) moved = 0;
            last = { ...middle(), at: event.timeStamp, speedX: 0, speedY: 0 };
            spread = spreadOf();
        };
        const move = (event) => {
            if (!pointers.has(event.pointerId)) return;
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const at = middle();
            const dx = at.x - last.x;
            const dy = at.y - last.y;
            moved += Math.hypot(dx, dy);
            sky.drag(dx, dy);
            const elapsed = Math.max(1, event.timeStamp - last.at);
            last = { ...at, at: event.timeStamp, speedX: 0.6 * (dx / elapsed) + 0.4 * last.speedX, speedY: 0.6 * (dy / elapsed) + 0.4 * last.speedY };
            const now = spreadOf();
            if (spread && now) sky.zoom(spread / now);
            spread = now;
        };
        const up = (event) => {
            if (!pointers.delete(event.pointerId)) return;
            if (pointers.size) {
                last = { ...middle(), at: event.timeStamp, speedX: 0, speedY: 0 };
                spread = spreadOf();
            } else if (moved < 6) {
                pick.current?.(sky.constellationAt(event.clientX, event.clientY));
            } else if (event.timeStamp - last.at < 60) {
                sky.letGo(last.speedX, last.speedY);
            }
        };
        const wheel = (event) => {
            event.preventDefault();
            sky.zoom(Math.exp(event.deltaY * (event.deltaMode ? 0.05 : 0.0016)));
        };
        const STEPS = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
        const key = (event) => {
            if (event.target !== target) return;
            if (STEPS[event.key]) sky.drag(...STEPS[event.key]);
            else if (event.key === "+" || event.key === "=") sky.zoom(0.8);
            else if (event.key === "-") sky.zoom(1.25);
            else return;
            event.preventDefault();
        };

        target.addEventListener("pointerdown", down);
        target.addEventListener("pointermove", move);
        target.addEventListener("pointerup", up);
        target.addEventListener("pointercancel", up);
        target.addEventListener("wheel", wheel, { passive: false });
        target.addEventListener("keydown", key);
        return () => {
            target.removeEventListener("pointerdown", down);
            target.removeEventListener("pointermove", move);
            target.removeEventListener("pointerup", up);
            target.removeEventListener("pointercancel", up);
            target.removeEventListener("wheel", wheel);
            target.removeEventListener("keydown", key);
        };
    }, [element, sky, enabled]);
}
