import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Mirrors the tsconfig path aliases so feature logic can be unit-tested.
export default defineConfig({
  resolve: {
    alias: {
      '@domain': fileURLToPath(new URL('./packages/domain/src', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: { environment: 'node' },
});
