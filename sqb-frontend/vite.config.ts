import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.VITE_BACKEND_URL || 'https://hieudv.id.vn'
  return {
  plugins: [react()],
  // sockjs-client (realtime) tham chiếu `global` của Node — không có trong browser,
  // làm dev server crash ngay khi load app (ReferenceError: global is not defined)
  define: { global: 'globalThis' },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    rollupOptions: {
      output: {
        // Tách vendor ít đổi ra khỏi bundle app — browser cache lâu, deploy bản mới
        // chỉ phải tải lại phần code app thay vì toàn bộ 515kB
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'query-vendor': ['@tanstack/react-query', 'axios', 'zustand'],
          'realtime-vendor': ['@stomp/stompjs', 'sockjs-client'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: backend,
        changeOrigin: true,
        secure: true,
        ws: true,
        // Backend chặn request có Origin/Referer lạ (403) — rewrite về cùng origin backend
        headers: { Origin: backend, Referer: `${backend}/` },
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('origin', backend)
            proxyReq.setHeader('referer', `${backend}/`)
          })
        },
      },
    },
  },
  }
})
