# Hono + GitHub Token + Drizzle + AWS SAM 学习步骤

## 目标架构

```txt
Browser / API Client
  -> API Gateway
  -> AWS Lambda / Hono
      -> GitHub API
      -> AWS Secrets Manager
      -> RDS PostgreSQL / Drizzle
```

## 阶段 1：本地理解 Hono API

目标：先在本地写出一个可运行的 Hono 服务。

需要完成：

1. 初始化 Node.js / TypeScript 项目。
2. 安装 Hono。
3. 编写基础接口：

```txt
GET /health
```

4. 本地启动服务并测试接口。

验收标准：

```txt
访问 /health 返回 { ok: true }
```

---

## 阶段 2：通过 GitHub Token 获取个人信息

目标：后端接口接收 GitHub Personal Access Token，然后调用 GitHub API。

接口设计：

```txt
POST /github/profile
```

请求示例：

```json
{
  "token": "github_pat_xxx"
}
```

后端调用：

```txt
GET https://api.github.com/user
Authorization: Bearer <token>
```

注意事项：

1. 不要把 GitHub Token 写死在代码里。
2. 不建议长期保存用户的 GitHub Token。
3. 只保存必要的 GitHub 用户信息，例如 login、github_id、name、avatar_url。

验收标准：

```txt
传入有效 token 后，可以返回 GitHub 用户信息。
```

---

## 阶段 3：加入 PostgreSQL 和 Drizzle

目标：使用 Drizzle 操作 PostgreSQL，实现 CRUD。

建议表结构：

```txt
github_profiles
  id
  github_id
  login
  name
  avatar_url
  created_at
  updated_at
```

需要完成：

1. 安装 drizzle-orm、drizzle-kit、postgres 驱动。
2. 编写 schema。
3. 配置 drizzle.config.ts。
4. 生成 migration。
5. 执行 migration。
6. 编写 CRUD 接口。

接口建议：

```txt
GET    /profiles
GET    /profiles/:id
POST   /profiles
PATCH  /profiles/:id
DELETE /profiles/:id
```

验收标准：

```txt
可以创建、查询、更新、删除 GitHub profile 数据。
```

---

## 阶段 4：把 Hono 改造成 Lambda Handler

目标：让 Hono 应用能运行在 AWS Lambda。

核心代码形式：

```ts
import { Hono } from 'hono'
import { handle } from 'hono/aws-lambda'

const app = new Hono()

app.get('/health', c => c.json({ ok: true }))

export const handler = handle(app)
```

验收标准：

```txt
本地代码可以被 SAM build 识别，并导出 Lambda handler。
```

---

## 阶段 5：使用 SAM 部署 Lambda 和 API Gateway

目标：先部署最小版本，不急着加入 RDS/VPC。

需要完成：

1. 编写 template.yaml。
2. 定义 AWS::Serverless::Function。
3. 配置 API Gateway 事件。
4. 执行 sam build。
5. 执行 sam deploy --guided。

验收标准：

```txt
部署完成后，可以通过 API Gateway URL 访问 /health。
```

---

## 阶段 6：加入 Secrets Manager

目标：数据库账号密码不写入代码，而是由 Lambda 从 Secrets Manager 读取。

Secret 内容示例：

```json
{
  "username": "app_user",
  "password": "strong-password",
  "host": "db.xxxxx.rds.amazonaws.com",
  "port": 5432,
  "dbname": "appdb"
}
```

Lambda IAM 需要：

```txt
secretsmanager:GetSecretValue
```

注意：

1. 权限要限制到指定 Secret ARN。
2. 不要给 secretsmanager:*。
3. 不要把 Secret 打印到日志。

验收标准：

```txt
Lambda 可以读取数据库连接信息，但日志中不会泄露密码。
```

---

## 阶段 7：使用 SAM 创建 VPC 网络

目标：创建 Lambda 和 RDS 使用的 VPC 网络。

需要的网络资源：

```txt
VPC
公有子网 x 1
私有子网 x 2
Internet Gateway
NAT Gateway
Route Table
Security Groups
```

网络规则：

```txt
公有子网默认路由 -> Internet Gateway
私有子网默认路由 -> NAT Gateway
Lambda 放私有子网
RDS 放私有子网
NAT Gateway 放公有子网
```

为什么需要 NAT Gateway：

```txt
Lambda 在私有子网内，如果要访问 GitHub API，需要通过 NAT Gateway 出公网。
```

验收标准：

```txt
Lambda 在私有子网中，既能访问 RDS，也能访问 GitHub API。
```

---

## 阶段 8：创建 RDS PostgreSQL

目标：使用 SAM / CloudFormation 创建 PostgreSQL 数据库。

RDS 关键配置：

```txt
Engine: postgres
PubliclyAccessible: false
DBSubnetGroup: 私有子网
SecurityGroup: 只允许 LambdaSecurityGroup 访问 5432
```

安全组关系：

```txt
LambdaSecurityGroup -> DatabaseSecurityGroup: 5432
```

注意：

1. RDS 不要暴露公网。
2. 数据库密码放 Secrets Manager。
3. Lambda 访问 RDS 主要靠网络和数据库账号密码，不是靠 IAM 直接授权。

验收标准：

```txt
Lambda 可以连接 RDS PostgreSQL，并执行 Drizzle CRUD。
```

---

## 阶段 9：配置 Lambda IAM 权限

Lambda 至少需要：

```txt
AWSLambdaBasicExecutionRole
AWSLambdaVPCAccessExecutionRole
secretsmanager:GetSecretValue
```

用途：

```txt
AWSLambdaBasicExecutionRole: 写 CloudWatch Logs
AWSLambdaVPCAccessExecutionRole: Lambda 连接 VPC 所需 ENI 权限
secretsmanager:GetSecretValue: 读取数据库 Secret
```

验收标准：

```txt
Lambda 可以写日志、进入 VPC、读取指定 Secret。
```

---

## 阶段 10：GitHub Actions 自动部署

目标：代码推送后自动执行 SAM 部署。

推荐方式：

```txt
GitHub Actions OIDC -> AWS IAM Role -> sam build -> sam deploy
```

不推荐：

```txt
长期保存 AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY
```

GitHub Actions 大致流程：

```txt
checkout code
setup node
install dependencies
build project
configure aws credentials by OIDC
sam build
sam deploy
```

验收标准：

```txt
推送 main 分支后，可以自动部署 SAM Stack。
```

---

## 推荐执行顺序

```txt
1. 本地 Hono API
2. GitHub Token 获取用户信息
3. 本地 PostgreSQL + Drizzle CRUD
4. Lambda Handler 改造
5. SAM 部署最小 Lambda/API Gateway
6. Secrets Manager
7. VPC + NAT Gateway
8. RDS PostgreSQL
9. Lambda 连接 RDS
10. GitHub Actions 自动部署
```

## 成本提醒

以下 AWS 资源可能产生费用：

```txt
RDS PostgreSQL
NAT Gateway
Secrets Manager
CloudWatch Logs
API Gateway 请求量
Lambda 请求量和执行时间
```

在真实部署前，应先确认 AWS 账号、区域和预算。
