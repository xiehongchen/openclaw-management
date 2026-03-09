import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler']],
      },
    })
  ],
  server: {
    middlewareMode: false,
    open: true,
    port: 5173,
    configureServer(server) {
      // 先处理 API 路由
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/api/status' && req.method === 'GET') {
          const { handleStatusRequest } = await import('./server/api')
          handleStatusRequest(req, res)
        } else {
          next()
        }
      })
    }
  }
})
