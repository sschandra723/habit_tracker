import { createContext, use, useEffect, useMemo, useState } from "react";
import { local } from "../lib/storage";

// public/theme.js applies the saved choice before the first paint, with these same rules.

const KEY = "theme";
const ThemeContext = createContext({ choice: "night", theme: "night", setChoice() {} });

const byClock = () => {
    const hour = new Date().getHours();
    return hour >= 7 && hour < 18 ? "day" : "night";
};

export function ThemeProvider({ children }) {
    const [choice, setChoice] = useState(() => local.get(KEY) ?? "night");
    const [clock, setClock] = useState(byClock);
    const theme = choice === "auto" ? clock : choice;

    useEffect(() => {
        const timer = setInterval(() => setClock(byClock()), 60_000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        local.set(KEY, choice);
    }, [choice]);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "day" ? "#e9eef3" : "#111a52");
    }, [theme]);

    const value = useMemo(() => ({ choice, theme, setChoice }), [choice, theme]);
    return <ThemeContext value={value}>{children}</ThemeContext>;
}

export const useTheme = () => use(ThemeContext);
