import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom has no layout, animation or canvas. These stand-ins let components mount without them.
window.matchMedia ??= (query) => ({
    matches: query.includes("reduce"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
});
window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};
HTMLCanvasElement.prototype.getContext = () => null;
window.scrollTo = () => {};

afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
