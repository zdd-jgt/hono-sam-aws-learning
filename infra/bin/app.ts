#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib'

import { GoCanaryStack } from '../lib/go-canary-stack.js'
import { PreviewMigrationStack } from '../lib/preview-migration-stack.js'
import { PreviewRouterStack } from '../lib/preview-router-stack.js'
import { PrEnvironmentStack } from '../lib/pr-environment-stack.js'

const app = new cdk.App()
const mode = app.node.tryGetContext('mode') ?? 'shared'

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? 'ap-northeast-1',
}

function requiredContext(name: string): string {
  const value = app.node.tryGetContext(name)
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing CDK context: -c ${name}=...`)
  }
  return value.trim()
}

function listContext(name: string): string[] {
  return requiredContext(name).split(',').map((value) => value.trim()).filter(Boolean)
}

if (mode === 'shared') {
  new PreviewRouterStack(app, 'HonoSamPreviewRouter', {
    env,
    description: 'Shared HTTP API and Lambda router for PR preview environments',
    tags: {
      Project: 'hono-sam-learning',
      Environment: 'preview-shared',
      ManagedBy: 'cdk',
    },
  })
} else if (mode === 'migrations') {
  new PreviewMigrationStack(app, 'HonoSamPreviewMigrations', {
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
} else if (mode === 'pr') {
  const branchName = requiredContext('branchName')
  const pullRequestNumber = Number(requiredContext('pullRequestNumber'))

  new PrEnvironmentStack(app, `HonoSamPreviewPr${pullRequestNumber}`, {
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
} else if (mode === 'go-canary') {
  new GoCanaryStack(app, 'HonoSamGoCanary', {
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
} else {
  throw new Error('CDK context mode must be shared, migrations, pr or go-canary')
}
