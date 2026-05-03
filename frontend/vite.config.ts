import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 5173,
        host: '127.0.0.1',
        proxy: {
          '/panel-api': {
            target: 'http://localhost:5050',
            rewrite: (path) => path.replace(/^\/panel-api/, ''),
            changeOrigin: true,
          },
        },
      },
      plugins: [react(), tailwindcss()],
      define: {},  // Gemini API key is server-side only — never expose to client bundle
      build: {
        minify: 'terser',
        terserOptions: {
          compress: {
            drop_console: mode === 'production',
            drop_debugger: true,
          },
        },
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
