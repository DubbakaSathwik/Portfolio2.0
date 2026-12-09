import { defineConfig, devices } from '@playwright/test';

/** Browser-level security tests (stored XSS in the CMS). Same production build + emulator as tests/e2e. */
const PORT = Number(process.env.E2E_PORT ?? 3100);
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', ...devices['Desktop Chrome'] },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/v1/health`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
