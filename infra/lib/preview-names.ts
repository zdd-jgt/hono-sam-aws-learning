export interface PreviewNames {
  deploymentKey: string
  databaseSchema: string
  resourceSuffix: string
  lambdaFunctionName: string
  cloudMapServiceName: string
}

const branchPattern = /^(feature|fix|chore|refactor|docs|test)-[a-z0-9]+(?:-[a-z0-9]+)*$/

// 命名转换只放在这里，防止 Workflow、CDK、数据库各自拼出不同名称。
export function createPreviewNames(branchName: string, pullRequestNumber: number): PreviewNames {
  const deploymentKey = branchName.trim().toLowerCase()
  if (!branchPattern.test(deploymentKey) || deploymentKey.length > 40) {
    throw new Error('branchName must look like feature-20260711 and contain at most 40 characters')
  }
  if (!Number.isSafeInteger(pullRequestNumber) || pullRequestNumber < 1) {
    throw new Error('pullRequestNumber must be a positive integer')
  }

  return {
    deploymentKey,
    // Schema 必须带 PR 编号。同一分支名被新 PR 复用时，旧 PR 的延迟清理不会误删新 Schema。
    databaseSchema: `${deploymentKey.replaceAll('-', '_')}_pr_${pullRequestNumber}`,
    resourceSuffix: `${deploymentKey}-pr-${pullRequestNumber}`,
    // Router 使用同一公式计算这个名称，因此这里不能擅自加 PR 编号。
    lambdaFunctionName: `hono-sam-preview-${deploymentKey}-api`,
    cloudMapServiceName: `go-${deploymentKey}`,
  }
}
