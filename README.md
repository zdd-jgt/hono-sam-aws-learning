# Hono SAM AWS Learning

这是一个用于学习 Serverless 后端开发和 AWS 部署流程的示例项目。项目使用 Hono 开发 API 和简单页面，通过 GitHub Personal Access Token 获取 GitHub 用户信息，并使用 Drizzle ORM 将数据保存到 PostgreSQL。项目同时支持本地运行和通过 AWS SAM 部署到 AWS Lambda。

## 项目目标

本项目用于理解以下内容：

- 使用 Hono 开发 TypeScript API
- 使用页面表单提交 GitHub Token
- 后端调用 GitHub API 获取用户信息
- 使用 PostgreSQL 保存数据
- 使用 Drizzle ORM 完成数据库 CRUD
- 使用 Docker 在本地运行 PostgreSQL
- 使用 AWS SAM 构建和部署 Lambda
- 理解 API Gateway、Lambda、VPC、私有子网、公有子网、NAT Gateway、安全组等 AWS 概念

## 技术栈

- **Node.js**：JavaScript / TypeScript 运行环境
- **TypeScript**：带类型检查的 JavaScript
- **Hono**：轻量级 Web 框架，用于开发 API 和页面
- **@hono/node-server**：本地运行 Hono 服务
- **hono/aws-lambda**：让 Hono 应用适配 AWS Lambda
- **PostgreSQL**：关系型数据库
- **Drizzle ORM**：TypeScript 数据库 ORM，用代码操作 PostgreSQL
- **drizzle-kit**：Drizzle 的迁移工具，用于生成和执行数据库 migration
- **postgres**：Node.js PostgreSQL 驱动
- **Docker**：本地运行 PostgreSQL 容器
- **AWS SAM**：Serverless Application Model，用于构建和部署 Lambda/API Gateway 等资源
- **esbuild**：将 TypeScript 打包成 Lambda 可运行的 JavaScript
- **AWS CLI**：本地访问和管理 AWS 资源的命令行工具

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
DELETE /profiles/:id
```

这些接口用于对 `github_profiles` 表进行新增、查询、修改和删除。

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
created_at  创建时间
updated_at  更新时间
```

## 项目结构

```txt
.
├── src/
│   ├── app.ts          # Hono 应用和所有路由
│   ├── local.ts        # 本地开发入口
│   ├── lambda.ts       # AWS Lambda 入口
│   └── db/
│       ├── client.ts   # Drizzle 数据库连接
│       └── schema.ts   # 数据库表结构
├── drizzle/            # Drizzle migration 文件
├── drizzle.config.ts   # Drizzle 配置
├── template.yaml       # AWS SAM 模板
├── samconfig.toml      # SAM 部署配置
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
```

不要把 `.env` 提交到 GitHub。

### 3. 安装依赖

```bash
npm install
```

### 4. 执行数据库迁移

```bash
npm run db:generate
npm run db:migrate
```

### 5. 启动本地服务

```bash
npm run dev
```

本地访问：

```txt
http://localhost:3000
```

## 常用命令

```bash
npm run dev
```

启动本地 Hono 服务。

```bash
npm run db:generate
```

根据 Drizzle schema 生成数据库 migration。

```bash
npm run db:migrate
```

将 migration 执行到 PostgreSQL。

```bash
sam build
```

使用 AWS SAM 构建 Lambda 部署产物。

```bash
sam deploy
```

将项目部署到 AWS。

## AWS 架构

当前 SAM 模板包含以下 AWS 资源：

- API Gateway HTTP API
- AWS Lambda
- VPC
- 1 个公有子网
- 2 个私有子网
- Internet Gateway
- NAT Gateway
- Elastic IP
- 公有路由表
- 私有路由表
- Lambda Security Group
- Database Security Group

当前模板已经准备了 VPC 和数据库安全组，但 RDS PostgreSQL 和 Secrets Manager 还可以作为后续步骤继续添加。

目标云上架构：

```txt
Browser
  -> API Gateway
  -> Lambda in private subnets
      -> GitHub API through NAT Gateway
      -> RDS PostgreSQL in private subnets
      -> Secrets Manager for DB credentials
```

## 费用提醒

以下 AWS 资源可能产生费用：

- **NAT Gateway**：按小时和流量计费，是学习阶段最需要注意的费用来源之一
- **Elastic IP / Public IPv4**：部分场景会按小时计费
- **RDS PostgreSQL**：数据库实例、存储和备份会产生费用
- **Secrets Manager**：按 Secret 数量和 API 调用计费
- **API Gateway**：按请求量计费
- **Lambda**：按请求次数和执行时间计费
- **CloudWatch Logs**：按日志写入和存储计费

如果只是临时学习，部署后不用时应及时删除 AWS Stack，避免 NAT Gateway 或 RDS 持续计费。

## 安全提醒

- 不要把 GitHub Token 提交到 GitHub
- 不要把 AWS Access Key 或 Secret Access Key 提交到 GitHub
- 不要提交 `.env`
- 不要在日志中打印 GitHub Token 或数据库密码
- 数据库密码后续应放入 AWS Secrets Manager
- 生产环境 API 不应长期保持无认证公开访问

## 后续可继续完成的内容

- 使用 SAM 创建 RDS PostgreSQL
- 使用 AWS Secrets Manager 保存数据库凭证
- Lambda 从 Secrets Manager 读取数据库连接信息
- Lambda 连接 VPC 内的 RDS PostgreSQL
- 使用 GitHub Actions + AWS OIDC 自动部署
- 收敛 IAM 权限，避免长期使用 AdministratorAccess
