import { defineConfig, devices } from '@playwright/test';

const releaseTests = [
  '**/foundation.spec.ts',
  '**/workspace.spec.ts',
  '**/beta-editing.spec.ts',
  '**/beta-import-playground.spec.ts',
  '**/release-quality.spec.ts',
  '**/security.spec.ts',
];
const crossBrowser = process.env.MINDSPRITE_CROSS_BROWSER === '1';
const channels = new Set(
  (process.env.MINDSPRITE_BROWSER_CHANNELS ?? '').split(','),
);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(crossBrowser
      ? [
          {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] },
            testMatch: releaseTests,
          },
          {
            name: 'webkit',
            use: { ...devices['Desktop Safari'] },
            testMatch: releaseTests,
          },
        ]
      : []),
    ...(['chrome', 'msedge'] as const)
      .filter((channel) => channels.has(channel))
      .map((channel) => ({
        name: channel,
        use: { ...devices['Desktop Chrome'], channel },
        testMatch: releaseTests,
      })),
  ],
  webServer: {
    command: 'pnpm preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
});
