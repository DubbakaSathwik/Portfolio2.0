import path from 'node:path';
import { defineConfig } from 'vitest/config';

const alias = {
  '@': path.resolve(import.meta.dirname, 'src'),
  'server-only': path.resolve(import.meta.dirname, 'tests/support/server-only.ts'),
};

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/server/**'],
      reporter: ['text-summary', 'json-summary'],
      // Recorded in TEST_REPORT.md; CI fails below these.
      thresholds: { lines: 85, statements: 82, functions: 85, branches: 68 },
    },
    projects: [
      {
        resolve: { alias },
        test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node' },
      },
      {
        resolve: { alias },
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          setupFiles: ['tests/support/integration-setup.ts'],
          // One shared test database: run files sequentially.
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
      {
        // Security regression suite (see SECURITY_TEST_RESULTS.md): real MongoDB + Auth emulator.
        resolve: { alias },
        test: {
          name: 'security',
          include: ['security-tests/**/*.test.ts'],
          environment: 'node',
          setupFiles: ['tests/support/integration-setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
