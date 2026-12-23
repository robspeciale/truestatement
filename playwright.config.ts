import { defineConfig } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3000);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 180_000,
  reporter: "list",
  outputDir: "e2e/test-results",
  use: {
    baseURL,
    trace: "on-first-retry",
    viewport: { width: 390, height: 844 },
  },
  projects: [{ name: "chromium" }],
  webServer: [
    {
      command: "node e2e/mock-supabase.mjs",
      url: "http://127.0.0.1:4177/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: `pnpm build && pnpm exec next start -p ${port}`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        ...process.env,
        SUPABASE_URL: "http://127.0.0.1:4177",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:4177",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
        SUPABASE_SECRET_KEY: "sb_secret_e2e",
      },
    },
  ],
});
