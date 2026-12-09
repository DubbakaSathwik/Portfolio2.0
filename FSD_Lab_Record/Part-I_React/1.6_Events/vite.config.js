import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Lets the lab's plain .js files contain JSX (same as create-react-app).
export default defineConfig({
  plugins: [react({ include: /\.(js|jsx)$/ })],
  css: { postcss: { plugins: [] } }, // keep this project self-contained
  esbuild: { loader: 'jsx', include: /src\/.*\.jsx?$/, exclude: [] },
  optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
})
