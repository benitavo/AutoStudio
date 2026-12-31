import path from 'node:path'
import { defineConfig } from '@playwright/test'

// End-to-end tests against the local dev server and the local database (.env.local).
//   npm run test:e2e                    public site (desktop and phone) + customer journey + photo
//                                         dropped on the home, no render
//   E2E_RENDER=1 npm run test:e2e       + one real render and one refused photo without a car (Gemini,
//                                         about 0.05 €: agree on a budget before running it)
// The installed Chrome is used (channel: 'chrome'): no browser download.
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // One worker: the customer journey runs in order on one account, and the dev server compiles
  // each page on its first visit.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL,
    channel: 'chrome',
    locale: 'fr-FR',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    env: { NODE_OPTIONS: `--require ${path.join(__dirname, 'e2e', 'fake-speech.cjs')}` },
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'ordinateur', testMatch: /site\.spec\.ts/, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      testMatch: /site\.spec\.ts/,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    // « Créer » in each language; sizes are set by the test.
    { name: 'langues', testMatch: /langues\.spec\.ts/ },
    { name: 'parcours', testMatch: /parcours\.spec\.ts/, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'prise-guidee',
      testMatch: /prise-guidee\.spec\.ts/,
      use: {
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
        // E2E_CAMERA: an .mjpeg shown by the fake camera instead of Chrome's test pattern.
        launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(process.env.E2E_CAMERA ? [`--use-file-for-fake-video-capture=${process.env.E2E_CAMERA}`] : [])] },
      },
    },
    {
      name: 'video',
      testMatch: /video\.spec\.ts/,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    {
      name: 'studio',
      testMatch: /studio\.spec\.ts/,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    { name: 'depot', testMatch: /depot\.spec\.ts/, use: { viewport: { width: 1440, height: 900 } } },
  ],
})
