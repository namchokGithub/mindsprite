import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { noticesPlugin } from './scripts/notices-plugin.js';
import { securityPlugin } from './scripts/security-plugin.js';
import { offlinePlugin } from './scripts/offline-plugin.js';

export default defineConfig({
  // Relative assets support both GitHub project Pages and a custom domain.
  base: './',
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(
      process.env.npm_package_version ?? 'development',
    ),
  },
  // Emit even small font files so production font-src can remain self-only.
  build: { assetsInlineLimit: 0 },
  plugins: [
    react(),
    tailwindcss(),
    securityPlugin(),
    noticesPlugin(),
    offlinePlugin(),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
