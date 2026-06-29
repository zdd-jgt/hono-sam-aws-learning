import { handle } from 'hono/aws-lambda'
import app from './app'

// lambda.ts 是 AWS Lambda 的入口文件。
// AWS 收到 HTTP 请求后，会调用 handler。
// handler 再把请求交给 Hono app 处理。
export const handler = handle(app)