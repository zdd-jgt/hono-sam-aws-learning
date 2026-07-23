import * as cdk from 'aws-cdk-lib'

import { GoCanaryStack } from '../lib/go-canary-stack.js'

// Go Canary 是正式环境的可选灰度服务，与 PR Preview 的共享 Router/CodeBuild 分开管理。
export function createGoCanaryStack(
  app: cdk.App,
  env: cdk.Environment,
  requiredContext: (name: string) => string,
  listContext: (name: string) => string[],
): GoCanaryStack {
  return new GoCanaryStack(app, 'HonoSamGoCanary', {
    env,
    stackName: 'hono-sam-go-canary',
    description: 'Optional production Go canary service for application-level traffic splitting',
    vpcId: requiredContext('vpcId'),
    availabilityZones: listContext('availabilityZones'),
    privateSubnetIds: listContext('privateSubnetIds'),
    privateSubnetRouteTableIds: listContext('privateSubnetRouteTableIds'),
    goSecurityGroupId: requiredContext('goSecurityGroupId'),
    ecsClusterName: requiredContext('ecsClusterName'),
    ecrRepositoryName: requiredContext('ecrRepositoryName'),
    goImageTag: requiredContext('goImageTag'),
    databaseSecretArn: requiredContext('databaseSecretArn'),
    databaseHost: requiredContext('databaseHost'),
    databaseName: requiredContext('databaseName'),
    cloudMapNamespaceId: requiredContext('cloudMapNamespaceId'),
    cloudMapNamespaceName: requiredContext('cloudMapNamespaceName'),
    desiredCount: Number(requiredContext('desiredCount')),
    tags: {
      Project: 'hono-sam-learning',
      Environment: 'production-canary',
      ManagedBy: 'cdk',
    },
  })
}
