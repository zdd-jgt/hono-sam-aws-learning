import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'

import { createPreviewRouterHandler } from './preview-router.js'

function event(headers: Record<string, string> = {}): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: '/profiles',
    rawQueryString: '',
    headers,
    requestContext: {
      accountId: 'test',
      apiId: 'test',
      domainName: 'example.test',
      domainPrefix: 'test',
      http: {
        method: 'GET',
        path: '/profiles',
        protocol: 'HTTP/1.1',
        sourceIp: '127.0.0.1',
        userAgent: 'test',
      },
      requestId: 'test',
      routeKey: '$default',
      stage: '$default',
      time: 'now',
      timeEpoch: 0,
    },
    isBase64Encoded: false,
  }
}

test('没有部署 Header 时拒绝请求', async () => {
  const handler = createPreviewRouterHandler(async () => {
    throw new Error('不应调用目标 Lambda')
  })

  const response = await handler(event())
  assert.equal(response.statusCode, 400)
})

test('非法部署名不能拼接成 Lambda 函数名', async () => {
  const handler = createPreviewRouterHandler(async () => {
    throw new Error('不应调用目标 Lambda')
  })

  const response = await handler(event({ 'X-Junigo-Deployment': '../production' }))
  assert.equal(response.statusCode, 400)
})

test('将原始事件转发给对应的 PR Lambda', async () => {
  let invokedFunction = ''
  const handler = createPreviewRouterHandler(async (input) => {
    invokedFunction = input.FunctionName ?? ''
    return {
      Payload: Buffer.from(JSON.stringify({
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ok: true }),
      })),
    }
  })

  const response = await handler(event({ 'X-Junigo-Deployment': 'feature-20260711' }))
  assert.equal(invokedFunction, 'hono-sam-preview-feature-20260711-api')
  assert.equal(response.statusCode, 200)
  assert.equal(response.body, '{"ok":true}')
})

test('目标 Lambda 执行失败时返回统一错误', async () => {
  const handler = createPreviewRouterHandler(async () => ({
    FunctionError: 'Unhandled',
  }))

  const response = await handler(event({ 'x-junigo-deployment': 'feature-20260711' }))
  assert.equal(response.statusCode, 502)
  assert.equal(response.body, '{"error":"preview backend execution failed"}')
})
