import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.js'],
    setupFiles: ['tests/unit/setup.js'],
    // The default is 5 seconds. With coverage and one worker for each core, the
    // slowest tests (geometry trials, repeated starts of the fuzzer command)
    // need more than that on a CI runner. A test that hangs still fails.
    testTimeout: 30000,
    coverage: {
      reporter: ['html', 'text', 'json', 'lcov'],
      reportsDirectory: './coverage',
    },
  },
});
