import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset URLs keep the build deployable from any GitHub Pages subpath.
  base: './',
  plugins: [tailwindcss()],
  // Bun 1.2 on macOS can miss workspace edits with native file watching.
  server: { watch: { usePolling: true, interval: 350 } },
})
