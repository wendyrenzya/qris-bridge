import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@qris-bridge/core': resolve(__dirname, 'src/core'),
    },
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/core/index.ts'),
      name: 'QRISBridge',
      fileName: (format) => `core/index.${format === 'es' ? 'js' : 'umd.cjs'}`,
      formats: ['es', 'umd'],
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
