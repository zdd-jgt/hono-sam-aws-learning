import { createHmac, timingSafeEqual } from 'node:crypto'

import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

const SESSION_COOKIE = 'hono_sam_session'
const SESSION_TTL_SECONDS = 8 * 60 * 60

export type AuthConfig = {
  username: string
  password: string
  sessionSecret: string
}

type SessionPayload = {
  username: string
  expiresAt: number
}

let cachedConfig: Promise<AuthConfig> | undefined

function requiredString(value: unknown, field: string) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`authentication field ${field} is missing`)
  }
  return value
}

export function parseAuthSecret(secretString: string): AuthConfig {
  const value = JSON.parse(secretString) as Record<string, unknown>
  return {
    username: requiredString(value.username, 'username'),
    password: requiredString(value.password, 'password'),
    sessionSecret: requiredString(value.sessionSecret, 'sessionSecret'),
  }
}

async function loadAuthConfig(): Promise<AuthConfig> {
  const secretArn = process.env.AUTH_SECRET_ARN?.trim()
  if (secretArn) {
    const result = await new SecretsManagerClient({}).send(
      new GetSecretValueCommand({ SecretId: secretArn }),
    )
    if (!result.SecretString) {
      throw new Error('authentication secret has no SecretString')
    }
    return parseAuthSecret(result.SecretString)
  }

  const configuredUsername = process.env.AUTH_USERNAME?.trim()
  const configuredPassword = process.env.AUTH_PASSWORD
  const configuredSessionSecret = process.env.AUTH_SESSION_SECRET
  if (configuredUsername && configuredPassword && configuredSessionSecret) {
    return {
      username: configuredUsername,
      password: configuredPassword,
      sessionSecret: configuredSessionSecret,
    }
  }

  // admin/123456 只用于本地学习，Lambda 上必须改用 Secrets Manager。
  if (!process.env.AWS_LAMBDA_FUNCTION_NAME && process.env.NODE_ENV !== 'production') {
    return {
      username: 'admin',
      password: '123456',
      sessionSecret: 'local-development-only-session-secret',
    }
  }

  throw new Error('authentication is not configured')
}

export function getAuthConfig() {
  if (!cachedConfig) {
    const pending = loadAuthConfig()
    cachedConfig = pending.catch((error) => {
      // 临时的 Secrets Manager 网络/限流错误不能污染整个 Lambda 容器。
      if (cachedConfig === pending) {
        cachedConfig = undefined
      }
      throw error
    })
  }
  return cachedConfig
}

// 仅供单元测试和本地重载配置使用。
export function resetAuthConfigCache() {
  cachedConfig = undefined
}

function safeEqual(left: string, right: string) {
  const leftDigest = createHmac('sha256', 'credential-comparison').update(left).digest()
  const rightDigest = createHmac('sha256', 'credential-comparison').update(right).digest()
  return timingSafeEqual(leftDigest, rightDigest)
}

export function verifyCredentials(
  username: string,
  password: string,
  config: AuthConfig,
) {
  return safeEqual(username, config.username) && safeEqual(password, config.password)
}

function encodePayload(payload: SessionPayload) {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
}

export function createSessionToken(
  config: AuthConfig,
  now = Date.now(),
) {
  const encoded = encodePayload({
    username: config.username,
    expiresAt: now + SESSION_TTL_SECONDS * 1000,
  })
  const signature = createHmac('sha256', config.sessionSecret)
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${signature}`
}

export function verifySessionToken(
  token: string,
  config: AuthConfig,
  now = Date.now(),
) {
  const [encoded, signature, extra] = token.split('.')
  if (!encoded || !signature || extra) {
    return false
  }

  const expected = createHmac('sha256', config.sessionSecret)
    .update(encoded)
    .digest('base64url')
  if (!safeEqual(signature, expected)) {
    return false
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as SessionPayload
    return payload.username === config.username && payload.expiresAt > now
  } catch {
    return false
  }
}

function cookieIsSecure(c: Context) {
  return process.env.AWS_LAMBDA_FUNCTION_NAME !== undefined ||
    c.req.header('x-forwarded-proto') === 'https'
}

export function setSessionCookie(c: Context, token: string) {
  const secure = cookieIsSecure(c)
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    // Cloudflare Pages 与 API Gateway 是跨站请求；本地 HTTP 仍使用 Lax。
    sameSite: secure ? 'None' : 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function clearSessionCookie(c: Context) {
  const secure = cookieIsSecure(c)
  deleteCookie(c, SESSION_COOKIE, {
    secure,
    sameSite: secure ? 'None' : 'Lax',
    path: '/',
  })
}

export async function getAuthenticatedUsername(c: Context) {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) {
    return null
  }
  const config = await getAuthConfig()
  return verifySessionToken(token, config) ? config.username : null
}

export const requireAuthentication: MiddlewareHandler = async (c, next) => {
  try {
    if (!await getAuthenticatedUsername(c)) {
      return c.json({ error: 'authentication required' }, 401)
    }
    await next()
  } catch (error) {
    console.error('authentication configuration failed', error)
    return c.json({ error: 'authentication is unavailable' }, 503)
  }
}
