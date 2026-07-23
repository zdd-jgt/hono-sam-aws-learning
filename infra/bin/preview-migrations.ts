import * as cdk from 'aws-cdk-lib'

import { PreviewMigrationStack } from '../lib/preview-migration-stack.js'

// 数据库迁移 CodeBuild 是共享执行器，不能由某一个 PR 环境替换。
export function createPreviewMigrationsStack(
  app: cdk.App,
  env: cdk.Environment,
  requiredContext: (name: string) => string,
  listContext: (name: string) => string[],
): PreviewMigrationStack {
  return new PreviewMigrationStack(app, 'HonoSamPreviewMigrations', {
    env,
    stackName: 'hono-sam-preview-migrations',
    description: 'Shared VPC CodeBuild runner for PR preview database migrations',
    vpcId: requiredContext('vpcId'),
    availabilityZones: listContext('availabilityZones'),
    privateSubnetIds: listContext('privateSubnetIds'),
    privateSubnetRouteTableIds: listContext('privateSubnetRouteTableIds'),
    databaseSecurityGroupId: requiredContext('databaseSecurityGroupId'),
    databaseSecretArn: requiredContext('databaseSecretArn'),
    databaseHost: requiredContext('databaseHost'),
    databaseName: requiredContext('databaseName'),
    repositoryUrl: 'https://github.com/zdd-jgt/hono-sam-aws-learning.git',
    tags: {
      Project: 'hono-sam-learning',
      Environment: 'preview-shared',
      ManagedBy: 'cdk',
    },
  })
}
