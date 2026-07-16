interface Env {
  // 共享 API Gateway 地址，例如 https://abc.execute-api.ap-northeast-1.amazonaws.com
  SHARED_API_BASE_URL: string
  // 当前 Pages 部署绑定的分支键，例如 feature-20260711。
  PREVIEW_DEPLOYMENT_KEY: string
}

interface PagesFunctionContext {
  request: Request
  env: Env
}

const deploymentPattern = /^[a-z][a-z0-9-]{0,39}$/

// 所有 /api/* 请求都由 Cloudflare 服务端转发，浏览器只看到一个同源地址。
export const onRequest = async ({ request, env }: PagesFunctionContext): Promise<Response> => {
  const apiBaseUrl = env.SHARED_API_BASE_URL?.trim().replace(/\/$/, '')
  const deploymentKey = env.PREVIEW_DEPLOYMENT_KEY?.trim().toLowerCase()

  if (!apiBaseUrl?.startsWith('https://') || !deploymentPattern.test(deploymentKey ?? '')) {
    return Response.json(
      { error: 'preview proxy is not configured' },
      { status: 500 },
    )
  }

  const incomingUrl = new URL(request.url)
  const backendPath = incomingUrl.pathname.replace(/^\/api(?=\/|$)/, '') || '/'
  const targetUrl = new URL(`${apiBaseUrl}${backendPath}`)
  targetUrl.search = incomingUrl.search

  const headers = new Headers(request.headers)
  // 永远覆盖浏览器传来的值，不能让客户端自行选择另一个 PR 环境。
  headers.set('x-junigo-deployment', deploymentKey!)
  headers.delete('host')

  return fetch(targetUrl, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual',
  })
}
