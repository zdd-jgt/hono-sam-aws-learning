# Hono SAM AWS Learning

这是一个用于学习后端开发和 AWS 部署流程的示例项目。Hono 负责公网 API、GitHub 调用和请求编排，Go 负责全部数据库操作；前端不会直接访问 Go。Hono 通过 AWS SAM 部署到 Lambda，Go 运行在 VPC 内的 ECS Fargate，并通过 Cloud Map 被 Lambda 发现。

## 项目目标

本项目用于理解以下内容：

- 使用 Hono 开发 TypeScript API
- 使用 Go 标准库开发 VPC 内部数据 API
- 使用页面表单提交 GitHub Token
- 后端调用 GitHub API 获取用户信息
- 使用 PostgreSQL 保存数据
- 使用 Go + pgx 完成数据库 CRUD
- 使用 Go 内置的版本化 migration 管理数据库结构
- 使用 Docker 在本地运行 PostgreSQL
- 使用 AWS SAM 构建和部署 Lambda
- 理解 API Gateway、Lambda、VPC、私有子网、公有子网、NAT Gateway、安全组等 AWS 概念

## 技术栈

- **Node.js**：JavaScript / TypeScript 运行环境
- **TypeScript**：带类型检查的 JavaScript
- **Hono**：轻量级 Web 框架，用于开发 API 和页面
- **Go**：实现私有数据服务并独占 PostgreSQL 访问
- **pgx**：Go 服务使用的 PostgreSQL 驱动和连接池
- **@hono/node-server**：本地运行 Hono 服务
- **hono/aws-lambda**：让 Hono 应用适配 AWS Lambda
- **PostgreSQL**：关系型数据库
- **Docker**：本地运行 PostgreSQL 容器
- **AWS SAM**：Serverless Application Model，用于构建和部署 Lambda/API Gateway 等资源
- **esbuild**：将 TypeScript 打包成 Lambda 可运行的 JavaScript
- **AWS CLI**：本地访问和管理 AWS 资源的命令行工具

当前还包含登录会话、Profile 保存后的 SNS/SQS 异步介绍生成，以及可选的
CloudWatch Synthetics 巡检和 Lambda Canary 灰度发布。

## 当前功能

### 页面

访问首页：

```txt
GET /
```

页面包含一个 GitHub Token 输入框。提交后会请求后端接口，获取 GitHub 用户信息并保存到数据库。

### 健康检查

```txt
GET /health
```

返回：

```json
{ "ok": true }
```

用于确认服务是否正常运行。

### 技术就绪检查

```txt
GET /ready
```

该接口会继续检查 `Hono Lambda -> Go ECS -> PostgreSQL` 链路。只有 Go 服务和
数据库都可用时才返回 HTTP 200；CloudWatch Synthetics 使用它做技术巡检。

### GitHub 连通性测试

```txt
GET /github/ping
```

用于测试 Lambda 是否可以访问 GitHub API。部署到 VPC 私有子网后，可以用它验证 NAT Gateway 出公网是否正常。

### 获取并保存 GitHub 用户信息

```txt
POST /github/profile
```

请求体：

```json
{
  "token": "your-github-token"
}
```

后端会：

1. 使用 Token 请求 GitHub API
2. 获取当前 GitHub 用户信息
3. 将用户信息保存到 PostgreSQL
4. 如果用户已存在，则更新原记录

注意：项目不会把 GitHub Token 保存到数据库。

### Profile CRUD

```txt
GET    /profiles
GET    /profiles/:id
POST   /profiles
PATCH  /profiles/:id
POST   /profiles/:id/introduction
DELETE /profiles/:id
```

这些公网接口都由 Hono 提供。Hono 再调用 Go 的 `/internal/*`，由 Go 完成实际数据库操作。

## 数据库表

主要表：

```txt
github_profiles
```

字段：

```txt
id          本地数据库自增 ID
github_id   GitHub 用户 ID，唯一
login       GitHub 用户名
name        GitHub 昵称
avatar_url  GitHub 头像地址
html_url    GitHub 主页地址
introduction 个人介绍
created_at  创建时间
updated_at  更新时间
```

## 项目结构

```txt
.
├── src/
│   ├── app.ts          # Hono 应用和所有路由
│   ├── local.ts        # 本地开发入口
│   └── lambda.ts       # AWS Lambda 入口
├── go-service/         # 数据库 CRUD、版本化 migration 和内部 API
├── frontend/           # React + TypeScript + Vite 前端
├── template.yaml       # AWS SAM 模板
├── samconfig.toml      # 可提交的通用 SAM 部署配置
├── samconfig.local.example.toml # 当前 AWS 环境配置示例
├── package.json
├── learning-steps.md   # 学习步骤记录
└── study-notes.md      # 学习笔记
```

## 本地运行

### 1. 启动本地 PostgreSQL

项目使用 Docker 启动 PostgreSQL：

```bash
docker run --name hono-sam-postgres   -e POSTGRES_USER=app_user   -e POSTGRES_PASSWORD=app_password   -e POSTGRES_DB=hono_sam_learning   -p 5432:5432   -d postgres:16
```

如果容器已经创建过，可以直接启动：

```bash
docker start hono-sam-postgres
```

### 2. 配置环境变量

项目根目录需要 `.env`：

```env
DATABASE_URL=postgres://app_user:app_password@localhost:5432/hono_sam_learning
DB_SCHEMA=public
GO_SERVICE_BASE_URL=http://localhost:3001
GO_SERVICE_TIMEOUT_MS=5000
GO_PORT=3001
GO_DB_MAX_CONNECTIONS=10
# 本地学习默认使用 admin/123456；也可以显式覆盖下面三个变量
# AUTH_USERNAME=admin
# AUTH_PASSWORD=change-me
# AUTH_SESSION_SECRET=local-only-secret
```

不要把 `.env` 提交到 GitHub。

云端必须配置 `AuthSecretArn`，SecretString 使用 JSON 字段
`username`、`password`、`sessionSecret`。不要把云端密码、Token 或 Secret
内容写进参数文件、日志或仓库。

### 3. 安装依赖

```bash
npm install
```

### 4. 执行本地 migration

```bash
npm run db:migrate
```

云上由 VPC 内的 ECS Fargate 一次性任务执行 migration；本地开发先运行同一个 Go migration
命令，确保数据库结构已经准备好。

### 5. 启动 Go 数据服务

```bash
npm run dev:go
```

### 6. 启动 Hono

```bash
npm run dev
```

本地访问：

```txt
http://localhost:3000
```

Hono 默认运行在 `3000`，并通过 `GO_SERVICE_BASE_URL` 调用运行在 `3001` 的 Go。详细说明见 `go-service/README.md`。

## 常用命令

```bash
npm run dev
```

启动本地 Hono 服务。

```bash
npm run dev:go
```

启动本地 Go 服务。

```bash
npm run db:migrate
```

在本地 PostgreSQL 中执行尚未应用的 Go migration。

```bash
sam build
```

使用 AWS SAM 构建 Lambda 部署产物。

```bash
cp samconfig.local.example.toml samconfig.local.toml
```

首次部署前复制本地配置示例，并在 `samconfig.local.toml` 中填写当前 AWS
账号的私有子网、安全组和前端地址。该文件已被 `.gitignore` 忽略。

```bash
sam deploy --config-file samconfig.local.toml
```

使用本地环境参数将项目部署到 AWS。`samconfig.toml` 只保存团队可共享的
通用设置；直接执行 `sam deploy` 不会带入当前账号的具体资源 ID。

`EnableSyntheticsCanary`、`EnableCanaryDeployment`、
`EnableProfileEventsMessaging` 和 `EnableApiAlarms` 默认都是 `false`。只有
明确确认费用、权限和流量策略后，才通过本地参数打开。
`EnableCanaryDeployment=true` 时会自动创建回滚告警，不需要再单独打开
`EnableApiAlarms`。

正式环境 GitHub Actions 工作流当前未绑定 GitHub Environment，需要在仓库级
`Settings -> Secrets and variables -> Actions` 中配置：

- Secret：`AWS_ROLE_ARN`、`AUTH_SECRET_ARN`、`DATABASE_SECRET_ARN`
- Variable：`PRIVATE_SUBNET_IDS`、`LAMBDA_SECURITY_GROUP_ID`
- Variable：`GO_SERVICE_BASE_URL`、`FRONTEND_ALLOWED_ORIGIN`、`DATABASE_HOST`
- Variable：`CLOUDFORMATION_EXECUTION_ROLE_ARN`
- 可选 Variable：`DATABASE_NAME`、`ECR_REPOSITORY_NAME`（都有仓库默认值）
- 可选 Variable：`GO_CANARY_SERVICE_BASE_URL`（Canary ECS 创建后才配置）
- 可选 Variable：`ENABLE_SYNTHETICS_CANARY`、`SYNTHETICS_SCHEDULE_EXPRESSION`
- 可选 Variable：`ENABLE_CANARY_DEPLOYMENT`、`ENABLE_PROFILE_EVENTS_MESSAGING`
- 可选 Variable：`ENABLE_API_ALARMS`、`GO_CANARY_PERCENT`

合并到 `main` 后，`Deploy Hono SAM API` 会按 `samconfig.toml` 自动部署公共
资源。未配置上述可选 Variable 时，Synthetics、消息链路、API 告警和灰度开关全部
保持关闭；自动部署会沿用 Variable 中保存的期望状态，避免误删已开启资源。需要临时
覆盖这些可能产生费用的功能时，也可以从 Actions 手动运行工作流并选择对应输入。
其中 `enable_canary_deployment` 控制 Hono Lambda 版本灰度，
`go_canary_percent` 控制 Hono 对 Go stable/canary 的应用层分流，两者不是
同一个开关。Go 灰度首次部署必须保持 `0`，详见
`docs/feature-go-canary.md`。
工作流会在构建前检查必需配置，缺失时立即停止，不会带着空参数部署。
它还会构建可信 `main-<SHA>` Go 镜像、推送到 ECR，并由公共 SAM Stack 创建
关闭 PR 时使用的共享 Schema 清理 TaskDefinition。
`preview` Environment 中的 `PREVIEW_*` 配置只供 PR 临时环境工作流使用，不能
替代这里的正式环境配置。

正式部署使用两个职责分离的角色：

- GitHub OIDC Role 只允许操作固定 SAM Stack、SAM 产物 Bucket、Go ECR 仓库，
  并且只能把固定执行 Role 传给 CloudFormation；
- CloudFormation Execution Role 负责创建模板声明的 Lambda、API Gateway、
  ECS TaskDefinition 和可选资源。

对应的正式环境 IAM 模板为：

- `infra/iam/formal-trust-policy.template.json`：附加到
  `hono-sam-github-formal-role` 的 Trust Policy，只允许仓库所有者从 `main`
  上的 `deploy.yml` 使用 GitHub OIDC；
- `infra/iam/formal-deployment-policy.template.json`：附加到
  `hono-sam-github-formal-role`，允许读取现有 SAM Managed Stack、使用固定
  SAM Bucket、推送或复用 ECR 镜像，并操作固定正式 Stack；
- `infra/iam/formal-cloudformation-execution-policy.template.json`：附加到
  `hono-sam-formal-cloudformation-role`，包含展开
  `AWS::Serverless-2016-10-31` 所需的 Transform 权限，以及创建模板资源的权限。

替换模板中的账号、区域、SAM Bucket 和 GitHub 不可变 ID 后，再分别更新 AWS
角色。仓库中的模板不会自动同步到 IAM；控制台手动补充权限时，必须同时回写模板。
不要把权限扩大到所有 Stack、Bucket、ECR 仓库或 IAM Role。

Synthetics 产物 Bucket 为避免删除非空 Bucket 导致 Stack 删除失败而保留策略。
删除模板 Stack 后，如不再需要巡检产物，请先确认保留期限，再手动清空并删除
对应的 `hono-sam-api-health` Artifact Bucket。

本地代码验证：

```bash
npm run typecheck
npm test
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix infra run build
npm --prefix infra run synth -- --quiet -c mode=shared
sam validate --lint
sam build
```

## AWS 架构

当前 `template.yaml` 管理：

- API Gateway HTTP API
- Hono Lambda 与 SQS Worker Lambda
- 共享 PR Schema 清理 ECS TaskDefinition、最小权限角色和日志组
- SNS、SQS 和死信队列
- 可选的 CloudWatch Synthetics、S3 产物 Bucket 与失败告警
- 可选的 Lambda CodeDeploy 灰度发布和回滚告警

VPC、子网、NAT Gateway、安全组、RDS、Secrets Manager、ECR、ECS Cluster/Service
和 Cloud Map 当前是手工创建的共享基础设施。PR migration 使用当前 PR Go 镜像启动 ECS
Fargate 一次性任务；关闭 PR 时使用共享的可信清理 Task Definition。

目标云上架构：

```txt
Browser
  -> API Gateway
  -> Lambda in private subnets
      -> SNS -> SQS -> Worker Lambda
          -> Go ECS -> RDS
      -> GitHub API through NAT Gateway
      -> Go ECS through Cloud Map
          -> RDS PostgreSQL in private subnets
          -> Secrets Manager for DB credentials

GitHub Actions
  -> ECS Fargate one-off migration task in private subnets
      -> Secrets Manager for DB credentials
      -> run Go migration against RDS before ECS deployment
```

PR 临时环境的目标架构、按目录构建规则和自动销毁边界见 `docs/pr-preview-environments.md`。

## 费用提醒

以下 AWS 资源可能产生费用：

- **NAT Gateway**：按小时和流量计费，是学习阶段最需要注意的费用来源之一
- **Elastic IP / Public IPv4**：部分场景会按小时计费
- **RDS PostgreSQL**：数据库实例、存储和备份会产生费用
- **Secrets Manager**：按 Secret 数量和 API 调用计费
- **API Gateway**：按请求量计费
- **Lambda**：按请求次数和执行时间计费
- **ECS Fargate**：运行中的 Go Task 按 CPU 和内存计费
- **Go Canary Fargate**：灰度期间额外的 Canary Task 会增加一份运行成本
- **ECS Fargate 一次性任务**：执行 PR migration 和 Schema 清理时按实际 CPU/内存运行时长计费
- **CloudWatch Logs**：按日志写入和存储计费
- **SNS / SQS**：异步 Profile 事件按请求量计费
- **CloudWatch Synthetics / S3**：启用巡检后按运行次数和产物存储计费
- **CloudWatch Alarm / CodeDeploy**：启用灰度时会创建回滚监控资源

如果只是临时学习，部署后不用时应及时删除 AWS Stack，避免 NAT Gateway 或 RDS 持续计费。

## 安全提醒

- 不要把 GitHub Token 提交到 GitHub
- 不要把 AWS Access Key 或 Secret Access Key 提交到 GitHub
- 不要提交 `.env`
- 不要在日志中打印 GitHub Token 或数据库密码
- 数据库密码后续应放入 AWS Secrets Manager
- 生产环境 API 不应长期保持无认证公开访问

## 后续可继续完成的内容

- 在 GitHub 和 AWS 控制台配置 OIDC、Environment Variables/Secrets，启用已准备的 PR 自动部署
- 增加定时兜底清理，处理工作流异常时遗留的 PR 资源
- 为 PR Pages 项目绑定 `pr-<number>.preview.zjdgr.xyz` 自定义域名
- 为公网写接口增加认证
- 收敛 IAM 权限，避免长期使用 AdministratorAccess
