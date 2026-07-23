import type { DeleteProfileResponse, HealthResponse, Profile, SessionResponse } from './types'

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()
const API_BASE_URL = (configuredBaseUrl || '/api').replace(/\/$/, '')

export class ApiRequestError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  // 生产环境和本地都只调用 Hono；Go 服务仅允许 Hono 在 VPC 内访问。
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...options?.headers,
    },
  })

  const data = await response.json().catch(() => null) as ({ error?: string } & T) | null

  if (!response.ok) {
    throw new ApiRequestError(
      data?.error || `请求失败（HTTP ${response.status}）`,
      response.status,
    )
  }

  return data as T
}

export function getSession() {
  return request<SessionResponse>('/auth/session')
}

export function login(username: string, password: string) {
  return request<SessionResponse>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
}

export function logout() {
  return request<SessionResponse>('/auth/logout', { method: 'POST' })
}

export async function checkHealth() {
  const result = await request<HealthResponse>('/health')
  return result.ok
}

export function listProfiles() {
  return request<Profile[]>('/profiles')
}

export function getProfile(id: number) {
  return request<Profile>(`/profiles/${id}`)
}

export function saveGithubProfile(token: string) {
  return request<Profile>('/github/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
}

export function updateProfileName(id: number, name: string | null) {
  return request<Profile>(`/profiles/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
}

export function generateProfileIntroduction(id: number) {
  return request<Profile>(`/profiles/${id}/introduction`, {
    method: 'POST',
  })
}

export function deleteProfile(id: number) {
  return request<DeleteProfileResponse>(`/profiles/${id}`, {
    method: 'DELETE',
  })
}
