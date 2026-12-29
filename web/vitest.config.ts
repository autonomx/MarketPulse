import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Playwright specs: the e2e suite and FCV-0's FirstChartView reference harness.
    exclude: [...configDefaults.exclude, 'tests/e2e/**', 'tests/fcv-reference/**'],
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
});
