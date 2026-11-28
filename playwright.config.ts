import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const defaultPort = 3219;
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${defaultPort}`;
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (existsSync(edge) ? edge : undefined),
    },
    trace: "retain-on-failure",
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    env: { BILLBOL_TEST_FIXTURES: "1", NEXT_PUBLIC_SUPABASE_URL: "https://billbol-qa.invalid", NEXT_PUBLIC_SUPABASE_ANON_KEY: "synthetic-browser-test-key" }, command: `npm run dev -- --hostname 127.0.0.1 --port ${defaultPort}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});


