# 手动 PR 预览授权

## 安全模型

- PR 自动工作流只运行测试，不申请 OIDC Token，不访问 AWS 或 Cloudflare。
- 所有预览部署由 `zdd-jgt` 从 `main` 手动执行。
- 公开仓库的 Fork PR 禁止直接部署；审查后先复制或 cherry-pick 到本仓库分支。
- GitHub Environment、OIDC Trust Policy、CODEOWNERS 和 Ruleset 共同限制部署。

## 第一次运行前配置 GitHub Environment

进入仓库：

```txt
Settings -> Environments -> New environment
```

创建 `preview`，逐项配置：

```txt
Required reviewers        zdd-jgt
Prevent self-review       关闭（只有一个审批账号时必须关闭）
Admin bypass              关闭
Deployment branches       Selected branches and tags
Branch rule               main
```

仓库是公开项目，因此 GitHub Free 也支持 Required reviewers。

## Ruleset

为 `main` 创建 Ruleset，并至少启用：

```txt
Require a pull request before merging
Require approvals: 1
Require review from Code Owners
Require status checks to pass
Block force pushes
Restrict deletions
```

建议要求通过的检查：

```txt
Branch / PR Guard
Detect changed components
Build frontend
Test Hono and Router
Test Go service and migrations
```

按改动未执行的组件 Job 会显示为 skipped，后续在最终部署工作流接通时再增加统一必需检查。

## 手动读取 OIDC claims

提交工作流文件后，从 `main` 打开：

```txt
Actions -> Deploy PR Preview (manual) -> Run workflow
```

填写一个本仓库、非 Draft、目标为 `main` 的打开 PR 编号。工作流会等待 `preview` Environment 审批；批准后只读取安全 claims，不登录 AWS。

将 Summary 中这些值用于替换 Trust Policy 模板占位符：

```txt
OIDC sub
actor_id
repository_id
repository_owner_id
job_workflow_ref
```

模板位置：`infra/iam/preview-trust-policy.template.json`。

## 当前不会发生的操作

- 不执行 `aws-actions/configure-aws-credentials`。
- 不执行 `cdk deploy`。
- 不推送 ECR 镜像。
- 不运行数据库迁移。
- 不创建或删除任何云资源。

## 关闭现有自动部署

- AWS 正式 SAM 工作流已改为只支持 `workflow_dispatch`，push 到 `main` 不再部署。
- PR Preview CI 仍会自动测试，但不会申请任何云权限。
- 如果 Cloudflare Pages 使用 Git Integration，还需在控制台关闭生产分支自动部署，并把 Preview branch 设置为 `None`；否则 Git push 仍会绕过 GitHub 手动工作流触发 Pages 部署。
