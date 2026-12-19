// End-to-end tests (npm run test:e2e). They run against the dev server in
// mock data mode, so they never touch the live APIs.
import { defineConfig, devices } from '@playwright/test';

const PORT = 5180;
const BUILT_PORT = 5181;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // MapLibre needs WebGL; headless Chromium draws it in software.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } }, testIgnore: /screenshots|offline/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /screenshots|offline/ },
    // The service worker only registers in a production build: a mock-mode build, served by `vite preview`.
    { name: 'offline', use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${BUILT_PORT}` }, testMatch: /offline/ },
    { name: 'screenshots', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } }, testMatch: /screenshots/ },
  ],
  webServer: [
    {
      command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
      env: { VITE_DATA_MODE: 'mock' },
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${BUILT_PORT} --strictPort`,
      env: { VITE_DATA_MODE: 'mock' },
      url: `http://localhost:${BUILT_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
