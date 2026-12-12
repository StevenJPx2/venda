// Stryker's settings for every package; scripts/mutate.mjs runs it in each.
import { join } from 'node:path';

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  vitest: {
    related: false,
    configFile: join(import.meta.dirname, 'vitest.mutate.config.mjs')
  },
  mutate: ['src/**/*.ts', '!src/**/*.d.ts', '!src/index.ts'],
  incremental: true,
  incrementalFile: 'node_modules/.mutation/incremental.json',
  reporters: ['json', 'clear-text'],
  jsonReporter: {
    fileName: 'node_modules/.mutation/report.json'
  },
  clearTextReporter: {
    reportTests: false,
    logTests: false,
    skipFull: true
  },
  tempDirName: 'node_modules/.stryker-tmp',
  cleanTempDir: 'always',
  ignoreStatic: true
};
