import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxyTarget = env.VITE_API_PROXY_TARGET?.trim() || 'http://localhost:3000'
  const performanceRelease = (
    process.env.CF_PAGES_COMMIT_SHA?.trim() ||
    env.VITE_PERFORMANCE_RELEASE?.trim() ||
    'local'
  ).slice(0, 128)

  return {
    plugins: [react()],
    define: {
      __PERFORMANCE_RELEASE__: JSON.stringify(performanceRelease),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  }
})
