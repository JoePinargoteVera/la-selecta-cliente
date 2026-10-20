import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 7_500 },
  fullyParallel: true,
  reporter: [['list'], ['html', { outputFolder: '../output/playwright/report', open: 'never' }]],
  outputDir: '../output/playwright/results',
  use: {
    baseURL: 'http://127.0.0.1:4200',
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npm start -- --host 127.0.0.1 --port 4200',
    url: 'http://127.0.0.1:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
