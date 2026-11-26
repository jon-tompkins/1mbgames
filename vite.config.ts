import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2022',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    modulePreload: false,
  },
  server: {
    host: '0.0.0.0',
    port: 8734,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 8735,
    strictPort: true,
  },
})
