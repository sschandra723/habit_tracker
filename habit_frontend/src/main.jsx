import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/base.css";
import App from "./App";
import CrashGuard from "./components/CrashGuard";
import { fetchOtherPages } from "./lazyPage";

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <CrashGuard>
            <App />
        </CrashGuard>
    </StrictMode>,
);
fetchOtherPages();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {})); // it's a bonus, not a need
}
