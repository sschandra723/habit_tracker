import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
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
