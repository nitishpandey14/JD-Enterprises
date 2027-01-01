import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    fileParallelism: false,
    testTimeout: 30000,
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**'],
  },
  resolve: {
    alias: {
      '@jd/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@jd/validators': path.resolve(__dirname, 'packages/validators/src/index.ts'),
      '@jd/api-client': path.resolve(__dirname, 'packages/api-client/src/index.ts'),
      '@jd/database': path.resolve(__dirname, 'packages/database/src/index.ts'),
    },
  },
});
