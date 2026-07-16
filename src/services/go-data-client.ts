import { randomUUID } from 'node:crypto'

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

// Hono 用这个错误区分 Go 返回的业务错误和网络错误。
export class GoDataServiceError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'GoDataServiceError'
    this.status = status
  }
}

function getBaseURL() {
  // 本地开发访问 localhost；部署到 AWS 后改成 Cloud Map 私有 DNS。
  return (process.env.GO_SERVICE_BASE_URL || 'http://localhost:3001').replace(/\/$/, '')
}

function getTimeoutMs() {
  const configured = Number(process.env.GO_SERVICE_TIMEOUT_MS || 5000)
  return Number.isFinite(configured) && configured > 0 ? configured : 5000
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), getTimeoutMs())

  try {
    const response = await fetch(`${getBaseURL()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'X-Request-Id': randomUUID(),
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

export function listProfiles() {
  return request<Profile[]>('/internal/profiles')
}

export function getProfile(id: number) {
  return request<Profile>(`/internal/profiles/${id}`)
}

export function createProfile(input: ProfileInput) {
  return request<Profile>('/internal/profiles', jsonRequest('POST', input))
}

export function upsertGitHubProfile(input: ProfileInput) {
  return request<Profile>('/internal/profiles/upsert', jsonRequest('POST', input))
}

export function updateProfile(id: number, input: ProfileUpdate) {
  return request<Profile>(`/internal/profiles/${id}`, jsonRequest('PATCH', input))
}

export function deleteProfile(id: number) {
  return request<DeleteProfileResult>(`/internal/profiles/${id}`, { method: 'DELETE' })
}

export function generateIntroduction(id: number) {
  return request<Profile>(`/internal/profiles/${id}/introduction`, { method: 'POST' })
}
