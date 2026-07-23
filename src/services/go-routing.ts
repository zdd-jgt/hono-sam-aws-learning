import { createHash } from 'node:crypto'

export type GoDeployment = 'stable' | 'canary'

export type GoRoutingHint = {
  // 相同的用户或资源 ID 尽量稳定路由到同一个 Go 版本。
  routingKey?: string
  // 只允许通过已鉴权的 Hono 业务路由传入强制目标。
  forceDeployment?: GoDeployment
}

export type GoServiceTarget = {
  deployment: GoDeployment
  baseURL: string
}

export class GoRoutingConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GoRoutingConfigurationError'
  }
}

function normalizeBaseURL(value: string) {
  return value.replace(/\/$/, '')
}

function getStableBaseURL() {
  // GO_SERVICE_BASE_URL 是旧配置名，保留回退以免影响现有部署。
  return normalizeBaseURL(
    process.env.GO_STABLE_BASE_URL ||
    process.env.GO_SERVICE_BASE_URL ||
    'http://localhost:3001',
  )
}

function getCanaryBaseURL() {
  const value = process.env.GO_CANARY_BASE_URL?.trim()
  return value ? normalizeBaseURL(value) : undefined
}

export function getGoCanaryPercent() {
  const rawValue = process.env.GO_CANARY_PERCENT?.trim() || '0'
  const value = Number(rawValue)

  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new GoRoutingConfigurationError('GO_CANARY_PERCENT must be an integer from 0 to 100')
  }
  return value
}

export function isCanaryBucket(routingKey: string, percent: number) {
  if (percent <= 0) return false
  if (percent >= 100) return true

  // 使用稳定哈希而不是 Math.random，避免同一资源在新旧版本间频繁跳转。
  const bucket = createHash('sha256').update(routingKey).digest().readUInt32BE(0) % 100
  return bucket < percent
}

export function selectGoServiceTarget(
  routingKey: string,
  hint: GoRoutingHint = {},
): GoServiceTarget {
  const stableTarget: GoServiceTarget = {
    deployment: 'stable',
    baseURL: getStableBaseURL(),
  }
  const canaryBaseURL = getCanaryBaseURL()

  if (hint.forceDeployment === 'stable') {
    return stableTarget
  }

  if (hint.forceDeployment === 'canary') {
    if (!canaryBaseURL) {
      throw new GoRoutingConfigurationError('GO_CANARY_BASE_URL is required for forced canary requests')
    }
    return { deployment: 'canary', baseURL: canaryBaseURL }
  }

  const percent = getGoCanaryPercent()
  if (percent === 0) {
    return stableTarget
  }
  if (!canaryBaseURL) {
    throw new GoRoutingConfigurationError('GO_CANARY_BASE_URL is required when GO_CANARY_PERCENT is greater than 0')
  }

  return isCanaryBucket(hint.routingKey || routingKey, percent)
    ? { deployment: 'canary', baseURL: canaryBaseURL }
    : stableTarget
}
