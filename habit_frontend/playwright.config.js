import { defineConfig, devices } from "@playwright/test";

// Runs the built app in a real browser against a real server on localhost:8080 (docker compose up)
export default defineConfig({
    testDir: "e2e",
    testMatch: "*.e2e.js",
    workers: 1,
    reporter: "list",
    use: {
        ...devices["Desktop Chrome"],
        baseURL: "http://localhost:3000",
        locale: "en-IN",
        timezoneId: "Asia/Kolkata", // half an hour off most of the world, which finds mistakes with dates
        serviceWorkers: "block", // except where working offline is what's being tested
        screenshot: "only-on-failure",
    },
    webServer: { command: "npm run preview", url: "http://localhost:3000", reuseExistingServer: true },
});
