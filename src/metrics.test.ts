import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildHttp5xxMetric, recordHttp5xxMetric } from './services/metrics'

test('构造供灰度回滚使用的 HTTP 5xx 指标', () => {
  const metric = buildHttp5xxMetric()

  assert.equal(metric.Namespace, 'HonoSam')
  assert.equal(metric.MetricData?.[0]?.MetricName, 'Http5xx')
  assert.deepEqual(metric.MetricData?.[0]?.Dimensions, [
    { Name: 'Service', Value: 'HonoApi' },
  ])
})

test('本地环境不上报 CloudWatch 指标', async () => {
  const originalFunctionName = process.env.AWS_LAMBDA_FUNCTION_NAME
  delete process.env.AWS_LAMBDA_FUNCTION_NAME

  try {
    assert.equal(await recordHttp5xxMetric(500), false)
  } finally {
    if (originalFunctionName) {
      process.env.AWS_LAMBDA_FUNCTION_NAME = originalFunctionName
    }
  }
})

test('Lambda 未启用 API 告警时不上报 CloudWatch 指标', async () => {
  const originalFunctionName = process.env.AWS_LAMBDA_FUNCTION_NAME
  const originalEnableMetrics = process.env.ENABLE_API_METRICS
  process.env.AWS_LAMBDA_FUNCTION_NAME = 'hono-test'
  process.env.ENABLE_API_METRICS = 'false'

  try {
    assert.equal(await recordHttp5xxMetric(500), false)
  } finally {
    if (originalFunctionName) process.env.AWS_LAMBDA_FUNCTION_NAME = originalFunctionName
    else delete process.env.AWS_LAMBDA_FUNCTION_NAME
    if (originalEnableMetrics) process.env.ENABLE_API_METRICS = originalEnableMetrics
    else delete process.env.ENABLE_API_METRICS
  }
})
