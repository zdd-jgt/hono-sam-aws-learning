import * as cdk from 'aws-cdk-lib'

import { PrEnvironmentStack } from '../lib/pr-environment-stack.js'

// 每个 PR 都创建自己的 Lambda、ECS Service、Cloud Map Service 和数据库 Schema。
export function createPreviewPrStack(
  app: cdk.App,
  env: cdk.Environment,
  requiredContext: (name: string) => string,
  listContext: (name: string) => string[],
): PrEnvironmentStack {
  const branchName = requiredContext('branchName')
  const pullRequestNumber = Number(requiredContext('pullRequestNumber'))

  return new PrEnvironmentStack(app, `HonoSamPreviewPr${pullRequestNumber}`, {
    env,
    stackName: `hono-sam-pr-${pullRequestNumber}`,
    description: `Ephemeral preview backend for ${branchName} PR #${pullRequestNumber}`,
    branchName,
    pullRequestNumber,
    vpcId: requiredContext('vpcId'),
    availabilityZones: listContext('availabilityZones'),
    privateSubnetIds: listContext('privateSubnetIds'),
    privateSubnetRouteTableIds: listContext('privateSubnetRouteTableIds'),
    lambdaSecurityGroupId: requiredContext('lambdaSecurityGroupId'),
    goSecurityGroupId: requiredContext('goSecurityGroupId'),
    ecsClusterName: requiredContext('ecsClusterName'),
    ecrRepositoryName: requiredContext('ecrRepositoryName'),
    goImageTag: requiredContext('goImageTag'),
    databaseSecretArn: requiredContext('databaseSecretArn'),
    authSecretArn: requiredContext('authSecretArn'),
    databaseHost: requiredContext('databaseHost'),
    databaseName: requiredContext('databaseName'),
    cloudMapNamespaceId: requiredContext('cloudMapNamespaceId'),
    cloudMapNamespaceName: requiredContext('cloudMapNamespaceName'),
  })
}
