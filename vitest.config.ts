import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      { find: 'declarative-tracker/dom', replacement: '/src/dom/index.ts' },
      { find: 'declarative-tracker/react', replacement: '/src/react/index.ts' },
      { find: /^declarative-tracker$/, replacement: '/src/index.ts' },
    ],
  },
  test: {
    environment: 'jsdom',
    include: ['{src,examples}/**/*.test.{ts,tsx}'],
    typecheck: {
      enabled: true,
      include: ['src/**/*.test-d.ts'],
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.test-d.ts', 'src/**/index.ts'],
    },
  },
});
