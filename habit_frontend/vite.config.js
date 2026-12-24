import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const RARELY_NEEDED = /-(latin-ext|vietnamese|math)-/; // letters that most visits never show

/** Turns src/service-worker.js into /sw.js, with the files this version of the app is made of. */
function serviceWorker() {
    return {
        name: "service-worker",
        apply: "build",
        enforce: "post",
        generateBundle(_, bundle) {
            const built = Object.keys(bundle).filter((file) => file.startsWith("assets/") && !RARELY_NEEDED.test(file));
            const files = ["/", "/theme.js", "/manifest.json", "/icon.svg", ...built.map((file) => `/${file}`)];
            const version = createHash("sha256").update(files.join()).update(bundle["index.html"].source).digest("hex").slice(0, 12);
            const source = readFileSync("src/service-worker.js", "utf8")
                .replace('"__VERSION__"', JSON.stringify(version))
                .replace('["__FILES__"]', JSON.stringify(files, null, 4));
            this.emitFile({ type: "asset", fileName: "sw.js", source });
        },
    };
}

export default defineConfig({
    plugins: [react(), serviceWorker()],
    // The variable names and output folder that the Vercel project was already set up with
    envPrefix: ["VITE_", "REACT_APP_"],
    build: { outDir: "build" },
    server: { port: 3000 },
    preview: { port: 3000 },
    test: {
        environment: "jsdom",
        setupFiles: "./src/test-setup.js",
        restoreMocks: true,
    },
});
