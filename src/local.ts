import { serve } from '@hono/node-server'
import app from './app'

// local.ts 只负责本地开发启动服务。
// 以后 npm run dev 跑的是这个文件。
serve({
  fetch: app.fetch,
  port: 3000,
})

console.log('Server is running on http://localhost:3000')