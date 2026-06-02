import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
  },
  resolve: {
    alias: {
      '@viz402/core': r('./packages/core/src/index.ts'),
      '@viz402/client': r('./packages/client/src/index.ts'),
      '@viz402/server': r('./packages/server/src/index.ts'),
      '@viz402/express': r('./packages/express/src/index.ts'),
    },
  },
});
