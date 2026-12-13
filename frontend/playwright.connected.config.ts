import { defineConfig, devices } from "@playwright/test";

const baseURL =
  "http://127.0.0.1:" + (process.env.PLAYWRIGHT_CONNECTED_PORT ?? "4181");
const engine = process.env.PLAYWRIGHT_ENGINE ?? "chromium";
if (engine !== "chromium" && engine !== "firefox" && engine !== "webkit")
  throw new Error("Choose chromium, firefox or webkit");
const profile =
  engine === "firefox"
    ? "Desktop Firefox"
    : engine === "webkit"
      ? "Desktop Safari"
      : "Desktop Chrome";
export default defineConfig({
  testDir: "./tests/connected",
  outputDir: "./connected-test-results",
  reporter: "list",
  workers: 1,
  timeout: 95_000,
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    {
      name: "connected-" + engine,
      use: {
        ...devices[profile],
        viewport: { width: 1440, height: 1000 },
      },
    },
  ],
  globalSetup: "./tests/connected/server.ts",
});
