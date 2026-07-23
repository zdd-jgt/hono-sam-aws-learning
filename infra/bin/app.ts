#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib'

import { createGoCanaryStack } from './go-canary.js'
import { createPreviewMigrationsStack } from './preview-migrations.js'
import { createPreviewPrStack } from './preview-pr.js'
import { createPreviewSharedStack } from './preview-shared.js'

const app = new cdk.App()
const mode = app.node.tryGetContext('mode') ?? 'shared'

export const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? 'ap-northeast-1',
}

export function requiredContext(name: string): string {
  const value = app.node.tryGetContext(name)
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing CDK context: -c ${name}=...`)
  }
  return value.trim()
}

export function listContext(name: string): string[] {
  return requiredContext(name).split(',').map((value) => value.trim()).filter(Boolean)
}

// 这里只负责选择入口；各类 Stack 的配置放在独立文件中，方便 PR 流程准确判断影响范围。
if (mode === 'shared') {
  createPreviewSharedStack(app, env)
} else if (mode === 'migrations') {
  createPreviewMigrationsStack(app, env, requiredContext, listContext)
} else if (mode === 'pr') {
  createPreviewPrStack(app, env, requiredContext, listContext)
} else if (mode === 'go-canary') {
  createGoCanaryStack(app, env, requiredContext, listContext)
} else {
  throw new Error('CDK context mode must be shared, migrations, pr or go-canary')
}
