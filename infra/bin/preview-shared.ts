import * as cdk from 'aws-cdk-lib'

import { PreviewRouterStack } from '../lib/preview-router-stack.js'

// 共享 Preview Router 跨所有 PR 使用，修改后需要在合并后由管理员单独部署。
export function createPreviewSharedStack(
  app: cdk.App,
  env: cdk.Environment,
): PreviewRouterStack {
  return new PreviewRouterStack(app, 'HonoSamPreviewRouter', {
    env,
    description: 'Shared HTTP API and Lambda router for PR preview environments',
    tags: {
      Project: 'hono-sam-learning',
      Environment: 'preview-shared',
      ManagedBy: 'cdk',
    },
  })
}
