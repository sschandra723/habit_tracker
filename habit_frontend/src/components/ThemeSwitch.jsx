import { flushSync } from "react-dom";
import { useTheme } from "../state/theme";
import Icon from "./Icon";
import "./ThemeSwitch.css";

/** Change the theme with the new one spreading out from wherever was pressed, like a door opening onto daylight. */
export function spreadFrom(element, change) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || calm) {
        change();
        return;
    }
    const root = document.documentElement;
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    root.style.setProperty("--from-x", `${x}px`);
    root.style.setProperty("--from-y", `${y}px`);
    root.style.setProperty("--reach", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    root.classList.add("theme-change");
    document
        .startViewTransition(() => flushSync(change))
        .finished.catch(() => {})
        .finally(() => root.classList.remove("theme-change"));
}

export default function ThemeSwitch() {
    const { theme, setChoice } = useTheme();
    const other = theme === "day" ? "night" : "day";
    return (
        <button type="button" className="icon-button theme-switch" aria-label={`Switch to ${other}`} onClick={(event) => spreadFrom(event.currentTarget, () => setChoice(other))}>
            <Icon name={theme === "day" ? "moon" : "sun"} />
        </button>
    );
}
