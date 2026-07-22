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

export type HealthResponse = {
  ok: boolean
}

export type DeleteProfileResponse = {
  deleted: boolean
  profile: Profile
}

export type SessionResponse = {
  authenticated: boolean
  username: string | null
}
