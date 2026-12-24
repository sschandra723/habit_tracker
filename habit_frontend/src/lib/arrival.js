// What a browser does by itself when it loads a page, for pages that are swapped without loading.

import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Moves the keyboard, and what a screen reader reads next, to the page's heading, unless the page has already placed it. */
export function focusHeading() {
    const page = document.getElementById("page");
    const heading = page?.querySelector("h1");
    if (!heading || page.contains(document.activeElement)) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
}

/** Starts every newly opened page at its top. Going back returns to where you were, which the browser sees to. */
export function Arrival() {
    const { pathname } = useLocation();
    const how = useNavigationType();
    const last = useRef(pathname);

    useLayoutEffect(() => {
        if (last.current === pathname) return;
        last.current = pathname;
        if (how !== "POP") window.scrollTo({ top: 0, behavior: "instant" });
        focusHeading();
    }, [pathname, how]);

    return null;
}

/** The name in the browser's tab, its history and its bookmarks, for as long as the component is shown. */
export function useTitle(title) {
    useEffect(() => {
        const before = document.title;
        document.title = title ? `${title} | HabitTracker` : "HabitTracker";
        return () => {
            document.title = before;
        };
    }, [title]);
}
