import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/the-last-darkroom/',
  test: {
    // Run tests in a node environment (systems have no browser dependencies).
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.prop.test.ts'],
  },
});
