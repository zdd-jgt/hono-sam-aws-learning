# PR 临时预览环境设计

> 状态：第一阶段已加入规则校验、变更检测、迁移命令和 Router Handler；尚未创建任何云资源。

## 目标

开发者创建或更新 PR 后，CI 根据改动目录只构建受影响的部分，并为该 PR 持续更新独立的预览环境。PR 合并或关闭后自动销毁临时资源。

每个 PR 对外只暴露一个稳定地址，例如：

```txt
https://pr-123.preview.zjdgr.xyz
```

静态页面由 Cloudflare 提供，同源的 `/api/*` 由 Pages Function 或 Worker 转发到共享 AWS API Gateway，并注入 `X-Junigo-Deployment`。共享 Router Lambda 根据这个 Header 直接调用该 PR 的 Hono Lambda。浏览器因此不需要知道 AWS 地址，也不需要为每个预览域名维护 CORS 白名单。

以分支 `feature-20260711`、PR `#123` 为例：

```txt
Header/对外部署键  feature-20260711
数据库 Schema     feature_20260711
内部资源后缀       feature-20260711-pr-123
Hono Lambda       hono-sam-preview-feature-20260711-api
```

Header 只是路由选择信息，不是身份认证。Router 的 IAM 权限还必须限制为只能调用 `hono-sam-preview-*`，外部 Fork PR 也不能得到部署权限。

## 工具边界

- AWS CDK：创建和更新 AWS 后端 Stack。
- Wrangler 或 Cloudflare API：发布 Cloudflare Pages/Worker 和配置预览域名。
- GitHub Actions：编排构建、部署、状态回写和清理。

AWS CDK 没有原生 Cloudflare 资源。如果要求全部资源由同一套 CDK 管理，需要改用 CDK for Terraform，并引入 AWS 与 Cloudflare Provider；这会增加学习和维护成本。当前推荐 AWS CDK + Wrangler。

## 资源隔离建议

为避免每个 PR 都创建 NAT Gateway 和 RDS，采用两层架构：

### 共享基础设施

- VPC、子网、NAT Gateway
- ECS Cluster、ECR Repository
- RDS 实例
- Cloud Map 私有命名空间
- GitHub OIDC Provider 和受限部署角色

### 每个 PR 独立资源

- CloudFormation/CDK Stack：`hono-sam-pr-<number>`
- Hono Lambda、ECS Service、日志组
- ECS Service、Task Definition、Cloud Map Service
- 独立数据库或 Schema、独立 Secret
- Cloudflare 预览部署、Pages Function/Worker 和独立预览地址

共享资源还包括一个 HTTP API、一个 Preview Router Lambda 和一个 VPC 内的 CodeBuild 迁移项目。不会为每个 PR 重复创建 API Gateway。

这是逻辑隔离，不是每个 PR 独占一套 VPC/RDS。若要求物理隔离，成本、创建时间和 AWS 配额都会显著增加，实施前必须单独确认。

## 变更检测与构建矩阵

检测以下四类路径：

```txt
frontend/**                         -> frontend_changed
src/**, package*.json, tsconfig*   -> hono_changed
go-service/**                      -> go_changed
infra/**, cdk.json                 -> infra_changed
```

- PR 第一次打开：无论改动目录如何，都要先保证后端和前端环境存在。
- 只有前端变化：只构建并发布 Cloudflare 前端。
- 只有 Hono 变化：只构建并更新 Lambda/CDK Stack。
- 只有 Go 变化：只构建 Go 镜像并更新 ECS Task Definition/Service。
- 基础设施变化：执行 CDK synth/diff，通过安全检查后更新后端。
- 多部分变化：只运行对应 Job，最后统一执行一次预览地址健康检查。

后端更新保持同一个 PR API Gateway 地址；前端通过同源 `/api` 代理访问它，因此后端更新时不需要重新打包前端。

## GitHub Actions 生命周期

当前仓库采用全手动部署模式：自动 PR Workflow 只负责 CI；只有 `zdd-jgt` 从 `main` 手动运行 `Deploy PR Preview (manual)` 后，部署链路才允许继续。Fork PR 必须先由管理员审查并复制到本仓库分支。

```txt
pull_request: opened/reopened/synchronize
  -> detect changes
  -> build/test affected components
  -> stop; do not request cloud credentials

workflow_dispatch by zdd-jgt from main
  -> validate PR and repository source
  -> wait for preview Environment approval
  -> verify OIDC claims
  -> CodeBuild 在 DB_SCHEMA 中执行 Go 迁移（首次创建必跑，后续按迁移文件变化）
  -> provision or update PR backend
  -> deploy affected frontend
  -> verify /health, /profiles and preview page
  -> comment the single preview URL on PR

pull_request: closed
  -> destroy PR CDK Stack
  -> delete PR ECS/Cloud Map resources and drop its database Schema
  -> delete Cloudflare preview route/deployment
  -> verify no resource with the PR tag remains
```

工作流应使用 `concurrency: pr-<number>`，新提交取消旧的部署，避免同一 PR 并发更新资源。

## 安全和成本门禁

- AWS 使用 GitHub OIDC，禁止保存长期 AWS Access Key。
- Cloudflare Token 使用最小权限并保存为 GitHub Environment Secret。
- 不要用具有云权限的 `pull_request_target` 检出并运行不受信任的 PR 代码。
- 外部 Fork PR 默认只运行构建和测试，不创建云资源；可信分支的 PR 才允许部署。
- 所有 PR 资源添加 `Project`、`Environment=pr`、`PullRequest=<number>` 和过期时间标签。
- 增加定时清理任务，删除已经关闭但因工作流失败而遗留的资源。
- RDS、NAT Gateway、ECS、CloudWatch 和 Secrets Manager 都可能持续计费，部署前设置预算告警。

## 后续实施顺序

1. 配置 GitHub OIDC 和最小权限部署角色（由用户在 AWS 控制台操作）。
2. 用 CDK 创建共享 HTTP API、Router Lambda 和迁移 CodeBuild 项目。
3. 实现 PR 后端 Stack 和稳定 Stack Output。
4. 增加 Cloudflare `/api` 同源代理并注入部署 Header。
5. 在现有 CI 后接入部署 Job，最后回写统一预览地址。
6. 实现关闭 PR 的销毁工作流及定时兜底清理。
