import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8082',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'build',
    sourcemap: false,
    minify: 'terser',
    // scripts/prerender-home.mjs looks up the built files here.
    manifest: isSsrBuild !== true,
    copyPublicDir: isSsrBuild !== true,
    rollupOptions: isSsrBuild
      ? {}
      : {
          output: {
            // Only what is named here moves. The home page needs React, but none of the other two.
            manualChunks(id) {
              if (id.includes('commonjsHelpers')) return 'vendor'
              if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor'
              if (/\/node_modules\/(three|@react-three)\//.test(id)) return 'three'
              if (/\/node_modules\/(gsap|framer-motion)\//.test(id)) return 'animations'
            },
          },
        },
  },
  ssr: {
    // Its CommonJS build cannot be imported by name.
    noExternal: ['react-helmet-async'],
  },
}))
