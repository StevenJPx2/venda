import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/dst/**/*.sim.ts'],
    testTimeout: 60_000,
    onConsoleLog: () => false
  }
});
