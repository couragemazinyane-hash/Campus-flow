import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          accounts: path.resolve(__dirname, 'accounts.html'),
          admin: path.resolve(__dirname, 'admin.html'),
          advertise: path.resolve(__dirname, 'advertise.html'),
          boardinghouse: path.resolve(__dirname, 'boardinghouse.html'),
          campus: path.resolve(__dirname, 'campus.html'),
          chat: path.resolve(__dirname, 'chat.html'),
          eden: path.resolve(__dirname, 'eden.html'),
          exchange: path.resolve(__dirname, 'exchange.html'),
          list: path.resolve(__dirname, 'list.html'),
          loans: path.resolve(__dirname, 'loans.html'),
          marketplace: path.resolve(__dirname, 'marketplace.html'),
          offline: path.resolve(__dirname, 'offline.html'),
          privacy: path.resolve(__dirname, 'privacy.html'),
          providers: path.resolve(__dirname, 'providers.html'),
          ratings: path.resolve(__dirname, 'ratings.html'),
          reviews: path.resolve(__dirname, 'reviews.html'),
          services: path.resolve(__dirname, 'services.html'),
          support: path.resolve(__dirname, 'support.html'),
          transport: path.resolve(__dirname, 'transport.html'),
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
