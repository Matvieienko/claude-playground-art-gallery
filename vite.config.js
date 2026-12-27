import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // The museum API caches responses together with their headers, so some come
    // without the CORS header and the browser blocks them. The proxy makes the
    // requests same-origin. `vite preview` uses it too; hosting needs its own rule.
    proxy: {
      '/api': {
        target: 'https://openaccess-api.clevelandart.org',
        changeOrigin: true,
        // Keep cookies of other localhost projects away from the museum server.
        configure: (proxy) => {
          proxy.on('proxyReq', (request) => request.removeHeader('cookie'))
        },
      },
    },
  },
})
