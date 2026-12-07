import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts on purpose: unit tests only cover pure TypeScript
// (the shared simulation), so they must not load the React/Tailwind/Devvit plugins.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts', 'data/**/*.test.ts'],
  },
});
