import { defineConfig, devices } from "@playwright/test";

const ONLY_IN_CHROME = /@chrome/; // needs something Playwright can only do there

// Runs the built app in real browsers against a real server on localhost:8080 (docker compose up)
export default defineConfig({
    testDir: "e2e",
    testMatch: "*.e2e.js",
    workers: 1,
    reporter: "list",
    projects: [
        { name: "chrome", use: devices["Desktop Chrome"] },
        { name: "firefox", use: devices["Desktop Firefox"], grepInvert: ONLY_IN_CHROME },
        { name: "iphone", use: devices["iPhone 15"], grepInvert: ONLY_IN_CHROME },
    ],
    use: {
        baseURL: "http://localhost:3000",
        locale: "en-IN",
        timezoneId: "Asia/Kolkata", // half an hour off most of the world, which finds mistakes with dates
        serviceWorkers: "block", // except where working offline is what's being tested
        screenshot: "only-on-failure",
    },
    webServer: { command: "npm run preview", url: "http://localhost:3000", reuseExistingServer: true },
});
