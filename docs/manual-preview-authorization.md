# PR 预览自动部署授权

## 安全模型

- 自动 CI 对所有 PR 开放，但不直接保存长期 AWS Access Key。
- 自动部署只接受 `zdd-jgt` 创建并触发的当前仓库 PR。
- Fork PR、其他账号 PR 和 Draft PR 只运行 CI，不部署。
- 真正持有 OIDC 权限的是固定引用 `main` 的 `_preview-deploy.yml` 和
  `_preview-destroy.yml`，PR 中修改同名工作流不会改变 IAM 信任目标。
- AWS IAM 继续使用不可变的 `actor_id`、`repository_id`、
  `repository_owner_id` 和 `job_workflow_ref` 收紧权限。

## GitHub Environment

进入：

```txt
Settings -> Environments -> New environment -> preview
```

为了实现 PR 更新后自动部署，配置为：

```txt
Required reviewers        不配置
Prevent self-review       不适用
Admin bypass              关闭
Deployment branches       Selected branches and tags
Branch rule               main
Branch rule               refs/pull/*/merge
```

取消人工审批意味着满足工作流和 IAM 条件的提交会立即产生云端变更及费用。
公开 Fork 仍然不会获得 Environment Secret，可信判断也会在可复用工作流中再次执行。
`refs/pull/*/merge` 只放行由 `pull_request` 事件产生的 PR merge ref，不会让普通
功能分支直接使用 `preview` Environment。

### Environment Secrets

```txt
PREVIEW_AWS_ROLE_ARN
PREVIEW_DATABASE_SECRET_ARN
PREVIEW_AUTH_SECRET_ARN
PREVIEW_CLOUDFLARE_API_TOKEN
```

### Environment Variables

```txt
PREVIEW_AWS_REGION=ap-northeast-1
PREVIEW_VPC_ID
PREVIEW_AVAILABILITY_ZONES
PREVIEW_PRIVATE_SUBNET_IDS
PREVIEW_PRIVATE_SUBNET_ROUTE_TABLE_IDS
PREVIEW_LAMBDA_SECURITY_GROUP_ID
PREVIEW_GO_SECURITY_GROUP_ID
PREVIEW_ECS_CLUSTER_NAME
PREVIEW_ECR_REPOSITORY_NAME
PREVIEW_DATABASE_HOST
PREVIEW_DATABASE_NAME
PREVIEW_CLOUDMAP_NAMESPACE_ID
PREVIEW_CLOUDMAP_NAMESPACE_NAME
PREVIEW_CLOUDFLARE_ACCOUNT_ID
PREVIEW_SHARED_API_BASE_URL
```

多个值均使用英文逗号分隔，并保持可用区、子网、路由表顺序一致。

## 获取不可变 GitHub OIDC ID

先把工作流文件合并到 `main`，然后运行：

```txt
Actions -> Inspect Preview OIDC Claims -> Run workflow
```

这个工作流只读取 claims，不登录 AWS，也不创建资源。把 Summary 中的：

```txt
actor_id
repository_id
repository_owner_id
```

填入 `infra/iam/preview-trust-policy.template.json`，再由用户在 AWS 控制台更新
预览部署角色的 Trust Policy。

## ECS migration 的三个 IAM Role

这里有三个不同角色，不要混在一起：

1. GitHub OIDC 部署角色：GitHub Actions 临时扮演，负责 CDK 部署、ECR 和受限
   `ecs:RunTask`。
2. migration Task Role：由 CDK 创建，容器运行时只读取数据库 Secret。
3. migration Execution Role：由 CDK 创建，供 ECS 拉取 ECR 镜像并写日志。

给 GitHub OIDC 部署角色增加
`infra/iam/preview-deployment-policy.template.json` 中的完整权限。替换账号和区域后，
它只允许：

```txt
在 hono-sam-cluster 中运行、查询和停止命名受限的 migration 任务
只向 ECS 传递命名受限的 migration Task/Execution Role
向 hono-sam-go-service 推送镜像并删除 PR 镜像
查询和删除 hono-sam-pr-* CloudFormation Stack
读取固定的 CDK Bootstrap 版本参数
扮演本账号、当前区域的固定 CDK Bootstrap Roles
```

`iam:PassRole` 仍然必须存在，但资源只能匹配公共 SAM 创建的
`hono-sam-github-crud-PreviewMigration*` 角色和
`hono-sam-pr-*-migration-*` 临时角色，并用
`iam:PassedToService=ecs-tasks.amazonaws.com` 限制接收方。不要扩大为 `role/*`。

## 用公共 SAM 部署共享可信清理任务

正式工作流 `Deploy Hono SAM API` 会构建包含 `go-drop-schema` 的可信 `main`
Go 镜像、推送到 ECR，再通过 `samconfig.toml` 部署 `template.yaml`。SAM Stack
会创建：

- 共享 Schema 清理 Task Definition；
- 最小权限 Task Role 和 Execution Role；
- 保留 7 天的 CloudWatch 日志组。

PR 关闭时，可信清理工作流从 `hono-sam-github-crud` Stack 输出
`PreviewMigrationTaskDefinitionArn` 自动读取 ARN，不再维护手工 GitHub Variable。
PR 打开时仍由 CDK 使用当前 PR 镜像创建临时 Task Definition，迁移完成后删除。

### 旧共享 CDK Stack 的处理

旧的 `hono-sam-preview-migrations` CDK Stack 不会被 SAM 自动删除。先部署并验证
公共 SAM TaskDefinition，再单独确认是否删除旧 Stack。删除是外部资源变更，必须再次
确认；不要手工删除任何 RDS Schema。

## 自动生命周期

```txt
同仓可信 PR 打开或更新
  -> CI
  -> CDK 创建临时 migration Task Definition
  -> ECS Fargate 在私有子网执行 migration
  -> 删除临时 migration Stack
  -> 自动部署变化的前端/后端
  -> 健康检查
  -> 更新 PR 预览评论和已部署 SHA

PR 合并或关闭
  -> ECS Fargate 使用 main 可信镜像删除独立数据库 Schema
  -> 删除 PR CloudFormation Stack
  -> 删除 PR ECR 镜像
  -> 删除 PR Cloudflare Pages 项目
```

自动失败时可以从 `main` 手动运行：

```txt
Deploy PR Preview (manual fallback)
Destroy PR Preview (manual fallback)
```

## Ruleset

`main` 至少启用：

```txt
Require a pull request before merging
Require approvals: 1
Require review from Code Owners
Require status checks to pass
Block force pushes
Restrict deletions
```

`.github/workflows/`、`infra/` 和数据库迁移仍由 `CODEOWNERS` 要求
`zdd-jgt` 审核。

建议要求通过的检查：

```txt
Branch / PR Guard
Detect changed components
Build frontend
Test Hono and Router
Test Go service and migrations
Validate CDK
```
