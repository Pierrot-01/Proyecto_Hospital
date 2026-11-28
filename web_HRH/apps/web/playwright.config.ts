import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? (process.env.E2E_API_TARGET ? 'http://localhost:5187' : 'http://localhost:5173'),
    trace: process.env.E2E_API_TARGET ? 'off' : 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: 'pnpm dev',
          url: process.env.E2E_API_TARGET ? 'http://localhost:5187' : 'http://localhost:5173',
          reuseExistingServer: !process.env.E2E_API_TARGET,
          timeout: 120_000,
        },
      }),
});
