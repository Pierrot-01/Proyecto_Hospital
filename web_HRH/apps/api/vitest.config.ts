import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: process.env.INTEGRATION_TESTS !== '1',
    include: ['test/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      all: true,
      include: [
        'src/modules/identity/domain/**/*.ts',
        'src/modules/appointments/domain/**/*.ts',
        'src/modules/diagnostics/domain/**/*.ts',
      ],
      thresholds: {
        statements: 80,
        branches: 70,
        functions: 80,
        lines: 80,
      },
    },
  },
});
