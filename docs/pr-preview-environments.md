# PR 临时预览环境设计

> 状态：代码侧已准备自动 CI、可信 PR 自动部署、增量更新和关闭清理；
> GitHub Environment、OIDC/IAM、共享 Router Stack 与 Cloudflare Token 仍需用户配置。

## 目标

开发者创建或更新 PR 后，CI 根据改动目录只构建受影响的部分，并为该 PR 持续更新独立的预览环境。PR 合并或关闭后自动销毁临时资源。

每个 PR 对外只暴露一个稳定地址，例如：

```txt
https://hono-sam-pr-123.pages.dev
```

以后需要使用自定义域名时，可以再把它绑定为
`https://pr-123.preview.zjdgr.xyz`，后端路由方式不变。

静态页面由 Cloudflare 提供，同源的 `/api/*` 由 Pages Function 或 Worker 转发到共享 AWS API Gateway，并注入 `X-Junigo-Deployment`。共享 Router Lambda 根据这个 Header 直接调用该 PR 的 Hono Lambda。浏览器因此不需要知道 AWS 地址，也不需要为每个预览域名维护 CORS 白名单。

以分支 `feature-20260711`、PR `#123` 为例：

```txt
Header/对外部署键  feature-20260711
数据库 Schema     feature_20260711_pr_123
内部资源后缀       feature-20260711-pr-123
Hono Lambda       hono-sam-preview-feature-20260711-api
```

预览资源只使用 Git 分支名和 PR 编号生成，不使用 PR 标题。PR 标题可以正常描述本次
改动，例如“增加 Go 灰度路由”，不必再以分支名开头。分支名仍需符合
`feature-YYYY-MMDD` 格式，因为它会进入 Header、Lambda 名称和数据库 Schema。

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
- VPC 内的共享 CodeBuild migration 项目
- CodeBuild 独立安全组和仅到 RDS 5432 的入站授权
- GitHub OIDC Provider 和受限部署角色

### 每个 PR 独立资源

- CloudFormation/CDK Stack：`hono-sam-pr-<number>`
- Hono Lambda、ECS Service、日志组
- ECS Service、Task Definition、Cloud Map Service
- 共享 RDS Secret 下的独立数据库 Schema
- Cloudflare 预览部署、Pages Function/Worker 和独立预览地址

共享资源还包括一个 HTTP API 和一个 Preview Router Lambda。不会为每个 PR 重复创建 API Gateway。
数据库 migration 不再借用 ECS Task Definition。GitHub Actions 启动固定的共享
CodeBuild 项目，传入 PR Commit SHA、`DB_SCHEMA` 和 `migrate` 操作。CodeBuild 在
私有子网内检出该 Commit，并运行 Go 的 `cmd/migrate`。PR 关闭时使用 `main` 的可信
Commit 运行 `cmd/drop-schema`，避免执行已关闭 PR 自己修改过的清理代码。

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
- 共享 Router 或 CodeBuild migration Stack 变化：CI 验证代码后阻止 PR 自动部署，必须合并后由管理员手动更新共享 Stack。
- 多部分变化：只运行对应 Job，最后统一执行一次预览地址健康检查。

共享基础设施拦截只匹配 Router、migration Stack 及其专用入口文件：

```txt
src/preview-router.ts
infra/lib/preview-router-stack.ts
infra/lib/preview-migration-stack.ts
infra/bin/preview-shared.ts
infra/bin/preview-migrations.ts
```

`infra/bin/go-canary.ts`、`infra/bin/preview-pr.ts` 和公共调度入口
`infra/bin/app.ts` 不属于共享 Router/CodeBuild。修改 Go Canary 或单个 PR
资源时，不会再因为共用一个 `app.ts` 而被误判为“共享基础设施变化”。

后端更新保持同一个 PR API Gateway 地址；前端通过同源 `/api` 代理访问它，因此后端更新时不需要重新打包前端。

## GitHub Actions 生命周期

当前仓库采用“公开 CI、受限自动部署”：所有 PR 可以运行 CI，但只有
`zdd-jgt` 创建并触发的同仓、非 Draft PR 才会调用固定在 `main` 的可信部署工作流。
Fork PR 和其他账号 PR 不会获得 AWS 或 Cloudflare 权限。

```txt
pull_request: opened/reopened/synchronize
  -> detect changes
  -> build/test affected components
  -> validate PR and repository source
  -> use OIDC to assume the restricted preview role
  -> StartBuild 调用共享 CodeBuild migration 项目
  -> CodeBuild 在 DB_SCHEMA 中执行 Go 迁移
  -> provision or update PR backend
  -> deploy affected frontend
  -> verify /health, /profiles and preview page
  -> comment the single preview URL on PR

pull_request: closed
  -> CodeBuild 使用 main 的可信清理程序删除数据库 Schema
  -> destroy PR CDK Stack and delete PR ECS/Cloud Map resources
  -> delete Cloudflare Pages project
  -> verify no resource with the PR tag remains
```

工作流应使用 `concurrency: pr-<number>`，新提交取消旧的部署，避免同一 PR 并发更新资源。

## 安全和成本门禁

- AWS 使用 GitHub OIDC，禁止保存长期 AWS Access Key。
- OIDC Role 只允许对固定的 `hono-sam-preview-database` 项目执行
  `codebuild:StartBuild`、`codebuild:BatchGetBuilds` 和 `codebuild:StopBuild`，不允许更新 CodeBuild 项目。
- CodeBuild 使用 CDK 创建的独立 Service Role，只读取数据库 Secret 和管理构建所需
  的 VPC ENI/日志；GitHub Actions 不读取数据库密码。
- Cloudflare Token 使用最小权限并保存为 GitHub Environment Secret。
- 不要用具有云权限的 `pull_request_target` 检出并运行不受信任的 PR 代码。
- 外部 Fork PR 默认只运行构建和测试，不创建云资源；可信分支的 PR 才允许部署。
- 所有 PR 资源添加 `Project`、`Environment=pr`、`PullRequest=<number>` 和过期时间标签。
- 保留手动销毁工作流；后续再增加定时清理任务，处理关闭工作流失败留下的资源。
- RDS、NAT Gateway、ECS、CodeBuild、CloudWatch 和 Secrets Manager 都可能产生费用，
  部署前设置预算告警。

## 后续实施顺序

1. 把当前工作流和 CDK 代码合并到 `main`。
2. 配置 GitHub `preview` Environment Variables/Secrets。
3. 获取 OIDC claims，在 AWS 控制台创建或更新最小权限部署角色。
4. 手动部署一次共享 HTTP API/Router Stack 和 CodeBuild migration Stack。
5. 给 OIDC Role 增加固定 CodeBuild 项目的 StartBuild/BatchGetBuilds/StopBuild 权限。
6. 创建 `zdd-jgt` 的同仓测试 PR，验证自动创建、增量更新和评论 URL。
7. 关闭测试 PR，验证 Schema、Stack、镜像和 Pages 项目全部清理。
8. 后续增加定时兜底清理和 AWS Budget 告警。
