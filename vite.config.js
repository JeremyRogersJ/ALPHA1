import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: true, // Expose to network for mobile testing
    port: 3000,
    open: '/index-game.html'
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: './index-game.html'
      },
      output: {
        manualChunks: {
          'three-vendor': ['three']
        }
      }
    }
  },
  optimizeDeps: {
    include: ['martinez-polygon-clipping', '@turf/buffer', '@turf/helpers']
  }
})