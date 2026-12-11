import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  {
    test: {
      name: 'api',
      root: 'apps/api',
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
        'src/modules/rag/domain/**/*.ts',
        ],
        thresholds: {
          statements: 90,
          branches: 85,
          functions: 85,
          lines: 90,
        },
      },
    },
  },
  {
    test: {
      name: 'contracts',
      root: 'packages/contracts',
      environment: 'node',
      include: ['src/**/*.spec.ts'],
    },
  },
]);
