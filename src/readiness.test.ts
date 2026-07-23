import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import app from './app'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  delete process.env.GO_SERVICE_BASE_URL
  delete process.env.GO_STABLE_BASE_URL
  delete process.env.GO_CANARY_BASE_URL
  delete process.env.GO_CANARY_PERCENT
})

test('readiness 即使开启灰度也只检查 Go stable 和数据库', async () => {
  process.env.GO_SERVICE_BASE_URL = 'http://go.test:8080'
  process.env.GO_CANARY_BASE_URL = 'http://go-canary.test:8080'
  process.env.GO_CANARY_PERCENT = '100'
  globalThis.fetch = async (input) => {
    assert.equal(String(input), 'http://go.test:8080/internal/ready')
    return Response.json({
      ok: true,
      service: 'go-data-service',
      database: 'ready',
    })
  }

  const response = await app.request('/ready')

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    ok: true,
    service: 'go-data-service',
    database: 'ready',
  })
})

test('数据库未就绪时 readiness 返回 503', async () => {
  globalThis.fetch = async () => Response.json({
    ok: false,
    service: 'go-data-service',
    database: 'unavailable',
  }, { status: 503 })

  const response = await app.request('/ready')

  assert.equal(response.status, 503)
})
