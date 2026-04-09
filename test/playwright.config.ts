import { defineConfig, devices } from "@playwright/test";

const BASE_URL = process.env.APP_URL || "http://127.0.0.1:8000";

export default defineConfig({
  testDir: "./specs",
  timeout: 30000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false,
  retries: 1,
  reporter: [["list"], ["html", { outputFolder: "test-results/html", open: "never" }]],
  use: {
    baseURL: BASE_URL,
    headless: true,
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "retain-on-failure",
    navigationTimeout: 15000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--no-sandbox", "--disable-web-security", "--host-resolver-rules=MAP localhost 127.0.0.1"],
        },
      },
    },
  ],
  outputDir: "test-results/artifacts",
});
