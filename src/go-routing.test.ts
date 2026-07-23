import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import {
  GoRoutingConfigurationError,
  isCanaryBucket,
  selectGoServiceTarget,
} from './services/go-routing'

afterEach(() => {
  delete process.env.GO_SERVICE_BASE_URL
  delete process.env.GO_STABLE_BASE_URL
  delete process.env.GO_CANARY_BASE_URL
  delete process.env.GO_CANARY_PERCENT
})

test('Go 灰度默认关闭并且兼容旧的 stable 配置', () => {
  process.env.GO_SERVICE_BASE_URL = 'http://go-stable.test:8080/'

  assert.deepEqual(selectGoServiceTarget('request-1'), {
    deployment: 'stable',
    baseURL: 'http://go-stable.test:8080',
  })
})

test('100% 灰度会选择 Canary，强制 stable 仍保留在稳定版', () => {
  process.env.GO_STABLE_BASE_URL = 'http://go-stable.test:8080'
  process.env.GO_CANARY_BASE_URL = 'http://go-canary.test:8080'
  process.env.GO_CANARY_PERCENT = '100'

  assert.equal(selectGoServiceTarget('profile:1').deployment, 'canary')
  assert.equal(
    selectGoServiceTarget('profile:1', { forceDeployment: 'stable' }).deployment,
    'stable',
  )
})

test('相同资源键的灰度分桶结果稳定', () => {
  const first = isCanaryBucket('profile:42', 25)
  assert.equal(isCanaryBucket('profile:42', 25), first)

  const buckets = Array.from({ length: 100 }, (_, index) =>
    isCanaryBucket(`profile:${index}`, 25))
  assert.ok(buckets.some(Boolean))
  assert.ok(buckets.some((value) => !value))
})

test('灰度比例大于 0 时必须配置 Canary 地址', () => {
  process.env.GO_CANARY_PERCENT = '10'

  assert.throws(
    () => selectGoServiceTarget('request-1'),
    GoRoutingConfigurationError,
  )
})

test('只允许 0 到 100 的整数灰度比例', () => {
  process.env.GO_CANARY_BASE_URL = 'http://go-canary.test:8080'
  process.env.GO_CANARY_PERCENT = '10.5'

  assert.throws(
    () => selectGoServiceTarget('request-1'),
    GoRoutingConfigurationError,
  )
})
