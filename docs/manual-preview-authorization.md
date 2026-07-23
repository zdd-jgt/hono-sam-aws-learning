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
PREVIEW_CODEBUILD_PROJECT_NAME=hono-sam-preview-database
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

## CodeBuild 的两个 IAM Role

这里有两个不同角色，不要混在一起：

1. GitHub OIDC 部署角色：GitHub Actions 临时扮演，只负责启动、查询和在超时/取消时停止固定的
   CodeBuild 项目。
2. CodeBuild Service Role：由 `HonoSamPreviewMigrations` CDK Stack 创建，构建
   期间读取数据库 Secret、创建 VPC ENI 和写 CloudWatch Logs。

给 GitHub OIDC 部署角色增加
`infra/iam/preview-deployment-policy.template.json` 中的完整权限。替换账号和区域后，
它只允许：

```txt
启动、查询和停止固定的 CodeBuild 项目
向 hono-sam-go-service 推送镜像并删除 PR 镜像
查询和删除 hono-sam-pr-* CloudFormation Stack
读取固定的 CDK Bootstrap 版本参数
扮演本账号、当前区域的固定 CDK Bootstrap Roles
```

资源必须固定为：

```txt
arn:aws:codebuild:<region>:<account>:project/hono-sam-preview-database
```

不要给这个角色 `codebuild:UpdateProject` 或 `iam:PassRole`，否则工作流可以改写
CodeBuild 的固定 BuildSpec 或替换 Service Role。模板还把本次构建允许覆盖的环境变量
限制为 `PREVIEW_OPERATION`、`SOURCE_SHA` 和 `DB_SCHEMA`，不能覆盖数据库 Secret、
Host、代码仓库地址。显式 `Deny` 还禁止通过 `StartBuild` 临时覆盖 BuildSpec、Build
Image、计算规格、特权模式或 Service Role。

`infra/iam/preview-codebuild-invoke-policy.template.json` 是只测试 CodeBuild 调用时使用
的子集；正常 PR 自动部署应只附加上面的完整 deployment policy，避免重复配置。

## 一次性部署共享 CodeBuild 项目

先准备数据库安全组 ID，然后按 `infra/README.md` 的 `mode=migrations` 命令手动部署
`HonoSamPreviewMigrations`。这一步会：

- 创建 `hono-sam-preview-database` CodeBuild 项目；
- 创建 CodeBuild Service Role；
- 创建无入站规则的 CodeBuild 安全组；
- 给数据库安全组增加来源为 CodeBuild 安全组的 PostgreSQL 5432 入站规则；
- 创建保留 7 天的 CodeBuild 日志组。

CodeBuild 在私有子网中运行，因此这些子网必须通过 NAT 访问 GitHub、Go Module 和
Secrets Manager。部署完成后，把 Stack 输出的 `CodeBuildProjectName` 写入 GitHub
Environment Variable `PREVIEW_CODEBUILD_PROJECT_NAME`。

## 自动生命周期

```txt
同仓可信 PR 打开或更新
  -> CI
  -> CodeBuild 在私有子网执行 migration
  -> 自动部署变化的前端/后端
  -> 健康检查
  -> 更新 PR 预览评论和已部署 SHA

PR 合并或关闭
  -> CodeBuild 使用 main 的可信 Commit 删除独立数据库 Schema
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
