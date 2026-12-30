import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

/**
 * Dedicated Vite config for producing a single-bundle build to inline
 * into apps-script/Index.html without affecting the main AI Studio vite.config.ts.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(process.cwd(), '.'),
      './lib/firebaseAuth': path.resolve(process.cwd(), 'src/lib/gasFirebaseStub.ts'),
    },
  },
  define: {
    'import.meta': '{}',
  },
  build: {
    outDir: 'dist-gas',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'app.js',
        assetFileNames: 'app.[ext]',
      },
    },
  },
});
