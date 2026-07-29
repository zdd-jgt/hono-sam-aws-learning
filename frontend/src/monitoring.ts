import { init } from '@diwang/sdk'

const PROJECT_ID = 'hono-sam-aws-learning'
let monitoringStarted = false

/**
 * 接收地址缺失或配置错误时保持静默降级，不影响宿主应用启动。
 */
export function initializePerformanceMonitoring(): void {
  if (monitoringStarted || typeof window === 'undefined') {
    return
  }

  const logUrl = import.meta.env.VITE_PERFORMANCE_LOG_URL?.trim()
  if (!logUrl) {
    return
  }

  try {
    init({
      logUrl,
      projectId: PROJECT_ID,
      release: __PERFORMANCE_RELEASE__,
      sampleRate: 0.1,
      captureError: true,
    })
    monitoringStarted = true
  } catch {
    console.warn('[Performance SDK] 监控初始化失败')
  }
}
