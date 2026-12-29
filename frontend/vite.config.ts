import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'AssistHantu — Personal Assistant & Wealth',
        short_name: 'AssistHantu',
        description: 'Private Personal Assistant, Wealth Management & Productivity PWA',
        theme_color: '#09090B',
        background_color: '#09090B',
        display: 'standalone',
        start_url: '/',
        shortcuts: [
          {
            name: 'Catat Transaksi',
            short_name: 'Transaksi',
            description: 'Catat pengeluaran atau pemasukan cepat',
            url: '/money?action=transaction',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
          },
          {
            name: 'Scan Struk',
            short_name: 'Scan Struk',
            description: 'Import foto struk menjadi struk digital',
            url: '/money?action=receipt',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
          },
          {
            name: 'Tulis Catatan',
            short_name: 'Note',
            description: 'Buka catatan pintar di Workspace',
            url: '/workspace?tab=notes',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
          },
        ],
        share_target: {
          action: '/money?action=receipt',
          method: 'GET',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
          },
        },
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'query-vendor': ['@tanstack/react-query', 'zustand'],
          'charts-recharts': ['recharts'],
          'charts-tv': ['lightweight-charts'],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
