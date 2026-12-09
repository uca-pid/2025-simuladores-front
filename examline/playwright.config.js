const { defineConfig } = require('@playwright/test');
const path = require('path');
const { cargarEnvE2E } = require('./e2e/helpers/env');

cargarEnvE2E();

const FRONT_URL = process.env.E2E_FRONT_URL || 'http://localhost:3000';
const BACK_URL = process.env.E2E_BACK_URL || 'http://localhost:4000';

module.exports = defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 4 * 60 * 1000,
  expect: {
    timeout: 20 * 1000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' },
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  snapshotPathTemplate: '{testDir}/__capturas__/{testFilePath}/{arg}{ext}',
  use: {
    baseURL: FRONT_URL,
    viewport: { width: 1366, height: 768 },
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    actionTimeout: 20 * 1000,
    navigationTimeout: 30 * 1000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm start',
      cwd: path.resolve(__dirname, '../../2025-simuladores-back/examline'),
      url: BACK_URL,
      reuseExistingServer: true,
      timeout: 120 * 1000,
    },
    {
      command: 'npm start',
      cwd: __dirname,
      url: FRONT_URL,
      reuseExistingServer: true,
      timeout: 180 * 1000,
      env: { BROWSER: 'none' },
    },
  ],
});
