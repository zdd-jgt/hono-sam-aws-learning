import { randomUUID } from 'node:crypto'

import {
  GoRoutingConfigurationError,
  selectGoServiceTarget,
  type GoRoutingHint,
} from './go-routing'

export type Profile = {
  id: number
  githubId: number
  login: string
  name: string | null
  avatarUrl: string | null
  htmlUrl: string | null
  introduction: string | null
  createdAt: string
  updatedAt: string
}

export type ProfileInput = {
  githubId: number
  login: string
  name?: string | null | undefined
  avatarUrl?: string | null | undefined
  htmlUrl?: string | null | undefined
}

export type ProfileUpdate = {
  login?: string
  name?: string | null
  avatarUrl?: string | null
  htmlUrl?: string | null
}

export type DeleteProfileResult = {
  deleted: boolean
  profile: Profile
}

export type ServiceReadiness = {
  ok: boolean
  service: string
  database: 'ready' | 'unavailable'
}

// Hono 用这个错误区分 Go 返回的业务错误和网络错误。
export class GoDataServiceError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'GoDataServiceError'
    this.status = status
  }
}

function getTimeoutMs() {
  const configured = Number(process.env.GO_SERVICE_TIMEOUT_MS || 5000)
  return Number.isFinite(configured) && configured > 0 ? configured : 5000
}

async function request<T>(
  path: string,
  options?: RequestInit,
  routingHint: GoRoutingHint = {},
): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), getTimeoutMs())
  const requestId = randomUUID()

  try {
    const target = selectGoServiceTarget(requestId, routingHint)
    console.info('Go service request routed', {
      deployment: target.deployment,
      path,
      requestId,
    })
    const response = await fetch(`${target.baseURL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'X-Request-Id': requestId,
        ...options?.headers,
      },
    })
    const data = await response.json().catch(() => null) as ({ error?: string } & T) | null

    if (!response.ok) {
      throw new GoDataServiceError(
        data?.error || `Go data service returned HTTP ${response.status}`,
        response.status,
      )
    }
    return data as T
  } catch (error) {
    if (error instanceof GoDataServiceError) {
      throw error
    }
    if (error instanceof GoRoutingConfigurationError) {
      throw new GoDataServiceError(error.message, 503)
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new GoDataServiceError('Go data service timeout', 504)
    }
    throw new GoDataServiceError('Go data service is unavailable', 502)
  } finally {
    clearTimeout(timeout)
  }
}

function jsonRequest(method: 'POST' | 'PATCH', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export function listProfiles(routingHint?: GoRoutingHint) {
  return request<Profile[]>('/internal/profiles', undefined, routingHint)
}

// Hono 的公开 readiness 会调用这个内部接口，确认 Go 与 PostgreSQL 都可用。
export function getServiceReadiness() {
  return request<ServiceReadiness>('/internal/ready', undefined, { forceDeployment: 'stable' })
}

export function getProfile(id: number, routingHint?: GoRoutingHint) {
  return request<Profile>(`/internal/profiles/${id}`, undefined, routingHint)
}

export function createProfile(input: ProfileInput, routingHint?: GoRoutingHint) {
  return request<Profile>('/internal/profiles', jsonRequest('POST', input), routingHint)
}

export function upsertGitHubProfile(input: ProfileInput, routingHint?: GoRoutingHint) {
  return request<Profile>('/internal/profiles/upsert', jsonRequest('POST', input), routingHint)
}

export function updateProfile(id: number, input: ProfileUpdate, routingHint?: GoRoutingHint) {
  return request<Profile>(`/internal/profiles/${id}`, jsonRequest('PATCH', input), routingHint)
}

export function deleteProfile(id: number, routingHint?: GoRoutingHint) {
  return request<DeleteProfileResult>(`/internal/profiles/${id}`, { method: 'DELETE' }, routingHint)
}

export function generateIntroduction(id: number, routingHint?: GoRoutingHint) {
  return request<Profile>(
    `/internal/profiles/${id}/introduction`,
    { method: 'POST' },
    routingHint,
  )
}
