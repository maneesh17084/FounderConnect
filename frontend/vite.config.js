import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // React and the router change rarely: a separate chunk stays cached across deploys.
        advancedChunks: {
          groups: [{ name: 'vendor', test: /node_modules[\/](react|react-dom|react-router|react-router-dom|scheduler)[\/]/ }],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
