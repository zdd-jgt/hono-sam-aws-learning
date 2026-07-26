import * as cdk from 'aws-cdk-lib'

import { PreviewMigrationStack } from '../lib/preview-migration-stack.js'

// PR migration 使用当前 PR 构建的 Go 镜像；执行完后工作流会删除这个临时 Stack。
export function createPreviewPrMigrationStack(
  app: cdk.App,
  env: cdk.Environment,
  requiredContext: (name: string) => string,
): PreviewMigrationStack {
  const pullRequestNumber = Number(requiredContext('pullRequestNumber'))

  return new PreviewMigrationStack(app, `HonoSamPreviewMigrationPr${pullRequestNumber}`, {
    env,
    stackName: `hono-sam-pr-${pullRequestNumber}-migration`,
    description: `Ephemeral ECS migration task for PR #${pullRequestNumber}`,
    taskFamily: `hono-sam-pr-${pullRequestNumber}-migration`,
    roleNamePrefix: `hono-sam-pr-${pullRequestNumber}-migration`,
    logGroupName: `/ecs/hono-sam-preview/pr-${pullRequestNumber}-migration`,
    ecrRepositoryName: requiredContext('ecrRepositoryName'),
    goImageTag: requiredContext('goImageTag'),
    databaseSecretArn: requiredContext('databaseSecretArn'),
    databaseHost: requiredContext('databaseHost'),
    databaseName: requiredContext('databaseName'),
    defaultCommand: 'migrate',
    environmentName: 'pr',
    pullRequestNumber,
  })
}
