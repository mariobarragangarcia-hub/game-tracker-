const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: process.env.CI ? 3 : 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      testMatch: "**/game-tracker.spec.js",
      use: { ...devices["Desktop Chrome"], serviceWorkers: "block" }
    },
    {
      name: "mobile-chromium",
      testMatch: "**/mobile-usability.spec.js",
      use: { ...devices["iPhone 13"], browserName: "chromium", serviceWorkers: "block" }
    },
    {
      name: "chromium-service-worker",
      testMatch: "**/service-worker.spec.js",
      use: { ...devices["Desktop Chrome"], serviceWorkers: "allow" }
    }
  ],
  webServer: {
    command: "python3 -m http.server 4173 --bind 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
