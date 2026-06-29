# Hono + GitHub + Docker PostgreSQL + Drizzle 学习笔记

这份笔记记录当前项目学习过程中已经用到的库、命令、概念解释和验证方法，方便后面复习。

## 当前项目位置

```txt
/Users/jgt/Desktop/hono-sam-aws-learning
```

## 当前已经完成的阶段

```txt
1. 创建本地 Hono API
2. 启动 /health 接口并返回 {"ok":true}
3. 新增 /github/profile 接口
4. 通过 GitHub Personal Access Token 获取 GitHub 用户信息
5. 使用 Docker 启动本地 PostgreSQL
6. 确认可以进入 psql，并看到 hono_sam_learning=#
```

---

## 一、用到的库

### hono

安装命令：

```bash
npm install hono
```

作用：

```txt
Hono 是一个 JavaScript / TypeScript Web 框架。
它用来开发 API 接口，比如 GET /health、POST /github/profile。
```

在项目中的用途：

```txt
接收请求
处理请求
返回 JSON 响应
```

示例：

```ts
import { Hono } from 'hono'

const app = new Hono()

app.get('/health', (c) => {
  return c.json({ ok: true })
})
```

---

### @hono/node-server

安装命令：

```bash
npm install @hono/node-server
```

作用：

```txt
让 Hono 应用可以在本地 Node.js 环境中启动。
```

在项目中的用途：

```txt
把 Hono 服务运行在 http://localhost:3000
```

示例：

```ts
import { serve } from '@hono/node-server'

serve({
  fetch: app.fetch,
  port: 3000,
})
```

---

### typescript

安装命令：

```bash
npm install -D typescript
```

作用：

```txt
让项目可以使用 TypeScript。
TypeScript 是带类型检查的 JavaScript，有助于减少代码错误。
```

---

### tsx

安装命令：

```bash
npm install -D tsx
```

作用：

```txt
直接运行 TypeScript 文件，比如 src/index.ts。
```

在 package.json 中的用法：

```json
{
  "scripts": {
    "dev": "tsx src/index.ts"
  }
}
```

启动命令：

```bash
npm run dev
```

---

### @types/node

安装命令：

```bash
npm install -D @types/node
```

作用：

```txt
提供 Node.js 的 TypeScript 类型定义。
让 TypeScript 能理解 Node.js 里的对象和 API。
```

---

### drizzle-orm

安装命令：

```bash
npm install drizzle-orm
```

作用：

```txt
Drizzle ORM 是在 TypeScript 代码里操作数据库的工具。
它可以帮我们用代码完成新增、查询、修改、删除。
```

后面用途：

```txt
定义数据库表结构
执行 CRUD 操作
连接 PostgreSQL
```

---

### drizzle-kit

安装命令：

```bash
npm install -D drizzle-kit
```

作用：

```txt
Drizzle 的命令行工具。
它负责根据 schema 生成 migration，并把 migration 执行到数据库。
```

后面会用到的命令：

```bash
npm run db:generate
npm run db:migrate
```

---

### postgres

安装命令：

```bash
npm install postgres
```

作用：

```txt
Node.js 连接 PostgreSQL 数据库的驱动。
Drizzle 会通过它连接数据库。
```

---

### dotenv

安装命令：

```bash
npm install dotenv
```

作用：

```txt
读取 .env 文件里的环境变量。
```

例如：

```env
DATABASE_URL=postgres://app_user:app_password@localhost:5432/hono_sam_learning
```

代码或配置里可以通过下面方式读取：

```ts
process.env.DATABASE_URL
```

---

## 二、用过的命令

### 创建项目目录

```bash
mkdir -p /Users/jgt/Desktop/hono-sam-aws-learning
cd /Users/jgt/Desktop/hono-sam-aws-learning
```

解释：

```txt
mkdir -p：创建文件夹，如果上级目录不存在也一起创建。
cd：进入这个项目目录。
```

---

### 初始化 Node.js 项目

```bash
npm init -y
```

解释：

```txt
npm：Node.js 的包管理工具。
init：初始化项目。
-y：使用默认配置。
```

生成文件：

```txt
package.json
```

package.json 的作用：

```txt
记录项目名称、依赖、脚本命令等信息。
```

---

### 安装 Hono

```bash
npm install hono
```

解释：

```txt
安装 Hono 框架，用来写 API 接口。
```

---

### 安装本地开发服务器

```bash
npm install @hono/node-server
```

解释：

```txt
让 Hono 可以在本地 Node.js 中启动服务。
```

---

### 安装 TypeScript 开发依赖

```bash
npm install -D typescript tsx @types/node
```

解释：

```txt
-D：开发阶段依赖。
typescript：TypeScript 支持。
tsx：直接运行 .ts 文件。
@types/node：Node.js 类型定义。
```

---

### 生成 TypeScript 配置

```bash
npx tsc --init
```

解释：

```txt
生成 tsconfig.json。
tsconfig.json 用来告诉 TypeScript 如何检查和编译代码。
```

---

### 启动本地服务

```bash
npm run dev
```

解释：

```txt
执行 package.json 里的 dev 命令。
当前 dev 命令通常是 tsx src/index.ts。
```

成功后访问：

```txt
http://localhost:3000/health
```

期望返回：

```json
{"ok":true}
```

---

### 测试 /health 接口

```bash
curl http://localhost:3000/health
```

解释：

```txt
curl 是命令行里的 HTTP 请求工具。
这里用它访问本地 /health 接口。
```

期望返回：

```json
{"ok":true}
```

---

### 测试 GitHub Profile 接口

```bash
curl -X POST http://localhost:3000/github/profile   -H "Content-Type: application/json"   -d '{"token":"你的 GitHub Token"}'
```

解释：

```txt
-X POST：使用 POST 请求。
-H "Content-Type: application/json"：告诉后端请求体是 JSON。
-d：发送 JSON 数据。
token：GitHub Personal Access Token。
```

注意：

```txt
不要把真实 GitHub Token 发给别人。
不要把真实 Token 提交到 GitHub。
```

成功后返回类似：

```json
{
  "id": 123456,
  "login": "your-name",
  "name": "Your Name",
  "avatar_url": "https://avatars.githubusercontent.com/u/xxx?v=4",
  "html_url": "https://github.com/your-name"
}
```

---

### 查看 Docker 是否安装

```bash
docker --version
```

解释：

```txt
查看 Docker 命令是否存在，以及 Docker 的版本。
```

成功示例：

```txt
Docker version 27.x.x, build xxxxx
```

---

### 查看 Docker 是否正在运行

```bash
docker info
```

解释：

```txt
查看 Docker Desktop / Docker Engine 是否正在运行。
```

如果看到：

```txt
Cannot connect to the Docker daemon
```

说明：

```txt
Docker 安装了，但 Docker Desktop 没启动。
需要先打开 Docker Desktop。
```

---

### 使用 Docker 启动 PostgreSQL

```bash
docker run --name hono-sam-postgres   -e POSTGRES_USER=app_user   -e POSTGRES_PASSWORD=app_password   -e POSTGRES_DB=hono_sam_learning   -p 5432:5432   -d postgres:16
```

解释：

```txt
docker run：启动一个新容器。
--name hono-sam-postgres：容器名字。
-e POSTGRES_USER=app_user：数据库用户名。
-e POSTGRES_PASSWORD=app_password：数据库密码。
-e POSTGRES_DB=hono_sam_learning：默认创建的数据库。
-p 5432:5432：把容器里的 5432 端口映射到本机 5432 端口。
-d：后台运行。
postgres:16：使用 PostgreSQL 16 镜像。
```

如果第一次执行看到：

```txt
Unable to find image 'postgres:16' locally
16: Pulling from library/postgres
Download complete
Extracting
```

解释：

```txt
本地没有 postgres:16 镜像，Docker 正在从 Docker Hub 下载 PostgreSQL 官方镜像。
这是正常现象，不是报错。
```

---

### 查看 PostgreSQL 容器是否运行

```bash
docker ps
```

解释：

```txt
查看正在运行的 Docker 容器。
```

期望看到：

```txt
hono-sam-postgres
```

状态应该类似：

```txt
Up ...
```

---

### 如果容器已存在但没运行

查看所有容器：

```bash
docker ps -a
```

启动已有容器：

```bash
docker start hono-sam-postgres
```

解释：

```txt
docker ps -a：查看所有容器，包括停止的容器。
docker start：启动一个已存在的容器。
```

---

### 进入 PostgreSQL 命令行

```bash
docker exec -it hono-sam-postgres psql -U app_user -d hono_sam_learning
```

解释：

```txt
docker exec：在正在运行的容器里执行命令。
-it：交互模式。
hono-sam-postgres：容器名字。
psql：PostgreSQL 命令行工具。
-U app_user：使用 app_user 用户连接。
-d hono_sam_learning：连接 hono_sam_learning 数据库。
```

成功后看到：

```txt
hono_sam_learning=#
```

退出 psql：

```sql
\q
```

---

## 三、核心概念解释

### API 接口

```txt
API 接口就是别人访问你程序的入口。
用户或工具发送请求，后端程序处理后返回结果。
```

例子：

```txt
GET /health
POST /github/profile
```

---

### GET

```txt
GET 通常表示读取数据。
```

例子：

```txt
GET /health
```

含义：

```txt
检查服务是否正常。
```

---

### POST

```txt
POST 通常表示提交数据。
```

例子：

```txt
POST /github/profile
```

含义：

```txt
把 GitHub Token 提交给后端，让后端去获取 GitHub 用户信息。
```

---

### JSON

```txt
JSON 是前后端常用的数据格式。
```

例子：

```json
{
  "ok": true
}
```

---

### localhost

```txt
localhost 表示你自己的电脑。
```

例子：

```txt
http://localhost:3000
```

含义：

```txt
访问你电脑上 3000 端口运行的本地服务。
```

---

### GitHub Personal Access Token

```txt
GitHub Token 可以理解成访问 GitHub 的临时钥匙。
程序拿到它以后，可以代表你请求 GitHub API。
```

安全注意：

```txt
不要把 Token 写死在代码里。
不要把 Token 提交到 GitHub。
不要把 Token 发给别人。
权限尽量给最少。
过期时间尽量短。
```

---

### Authorization Header

```txt
请求 GitHub API 时，Token 一般放在请求头里。
```

格式：

```txt
Authorization: Bearer <token>
```

解释：

```txt
Bearer 表示“我带着这个令牌来访问”。
```

---

### 数据库

```txt
数据库可以理解成更可靠、更适合程序使用的 Excel。
它负责长期保存数据。
```

本项目后面会保存：

```txt
GitHub 用户 ID
GitHub 用户名
昵称
头像地址
主页地址
创建时间
更新时间
```

---

### PostgreSQL

```txt
PostgreSQL 是一种数据库软件。
本地我们用 Docker 跑 PostgreSQL。
云上后面会用 AWS RDS PostgreSQL。
```

---

### Docker

```txt
Docker 可以把软件和它需要的运行环境打包成容器。
这次我们用 Docker 快速启动 PostgreSQL，不需要手动安装数据库到系统里。
```

---

### Docker 镜像

```txt
镜像可以理解成软件安装包。
postgres:16 就是 PostgreSQL 16 的官方镜像。
```

---

### Docker 容器

```txt
容器可以理解成镜像运行起来之后的实例。
hono-sam-postgres 就是我们本地运行的 PostgreSQL 容器。
```

---

### Drizzle

```txt
Drizzle 是 TypeScript 里的数据库操作工具。
它可以帮我们定义表结构，并用代码完成数据库 CRUD。
```

---

### CRUD

```txt
CRUD 是数据库四个基础操作。
```

```txt
Create：新增
Read：查询
Update：修改
Delete：删除
```

---

### Migration

```txt
Migration 是数据库结构变更记录。
比如创建一张表、增加一个字段、删除一个字段。
```

Drizzle 的流程：

```txt
schema.ts 定义表结构
npm run db:generate 生成 migration
npm run db:migrate 执行 migration 到数据库
```

---

## 四、当前 /health 接口代码解释

示例代码：

```ts
import { Hono } from 'hono'
import { serve } from '@hono/node-server'

const app = new Hono()

app.get('/health', (c) => {
  return c.json({ ok: true })
})

serve({
  fetch: app.fetch,
  port: 3000,
})

console.log('Server is running on http://localhost:3000')
```

逐行解释：

```ts
import { Hono } from 'hono'
```

```txt
从 hono 包里引入 Hono。
```

```ts
import { serve } from '@hono/node-server'
```

```txt
引入本地 Node.js 服务器启动工具。
```

```ts
const app = new Hono()
```

```txt
创建一个 Hono 应用。
```

```ts
app.get('/health', (c) => {
  return c.json({ ok: true })
})
```

```txt
定义 GET /health 接口。
访问这个接口时，返回 JSON：{"ok":true}。
```

```ts
serve({
  fetch: app.fetch,
  port: 3000,
})
```

```txt
把 Hono 应用启动在本地 3000 端口。
```

---

## 五、当前 /github/profile 接口代码解释

示例代码：

```ts
app.post('/github/profile', async (c) => {
  const body = await c.req.json<{ token?: string }>()

  if (!body.token) {
    return c.json({ error: 'token is required' }, 400)
  }

  const response = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${body.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'hono-sam-aws-learning',
    },
  })

  if (!response.ok) {
    return c.json(
      {
        error: 'failed to fetch GitHub profile',
        status: response.status,
      },
      400
    )
  }

  const profile = await response.json()

  return c.json({
    id: profile.id,
    login: profile.login,
    name: profile.name,
    avatar_url: profile.avatar_url,
    html_url: profile.html_url,
  })
})
```

解释：

```ts
app.post('/github/profile', async (c) => {
```

```txt
定义 POST /github/profile 接口。
async 表示里面会有异步操作，比如请求 GitHub API。
```

```ts
const body = await c.req.json<{ token?: string }>()
```

```txt
读取请求体里的 JSON，拿到 token。
```

```ts
if (!body.token) {
  return c.json({ error: 'token is required' }, 400)
}
```

```txt
如果没有传 token，就返回 400 错误。
400 表示客户端请求不正确。
```

```ts
const response = await fetch('https://api.github.com/user', ...)
```

```txt
后端去请求 GitHub 官方 API。
```

```ts
Authorization: `Bearer ${body.token}`
```

```txt
把 GitHub Token 放进请求头。
```

```ts
if (!response.ok) { ... }
```

```txt
如果 GitHub 返回失败，比如 token 无效，就返回错误。
```

```ts
const profile = await response.json()
```

```txt
把 GitHub 返回的 JSON 转成 JavaScript 对象。
```

```ts
return c.json({ ... })
```

```txt
只返回我们需要的字段，不把 GitHub 完整响应全部暴露出去。
```

---

## 六、后面马上要做的 Drizzle 文件

### .env

位置：

```txt
.env
```

内容：

```env
DATABASE_URL=postgres://app_user:app_password@localhost:5432/hono_sam_learning
```

作用：

```txt
保存本地数据库连接地址。
后面代码和 Drizzle 配置会从这里读取数据库地址。
```

注意：

```txt
.env 不应该提交到 GitHub，因为里面可能有密码。
```

---

### src/db/schema.ts

位置：

```txt
src/db/schema.ts
```

内容：

```ts
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

export const githubProfiles = pgTable('github_profiles', {
  id: serial('id').primaryKey(),

  githubId: integer('github_id').notNull().unique(),
  login: text('login').notNull(),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  htmlUrl: text('html_url'),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})
```

作用：

```txt
用 TypeScript 定义 PostgreSQL 表结构。
```

表名：

```txt
github_profiles
```

字段解释：

```txt
id：本地数据库自己的 ID，自动递增。
github_id：GitHub 用户 ID，唯一，不能重复。
login：GitHub 用户名，不能为空。
name：GitHub 昵称，可以为空。
avatar_url：头像地址，可以为空。
html_url：GitHub 主页地址，可以为空。
created_at：创建时间。
updated_at：更新时间。
```

---

### drizzle.config.ts

位置：

```txt
drizzle.config.ts
```

内容：

```ts
import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
})
```

作用：

```txt
告诉 drizzle-kit：
1. schema 文件在哪里
2. migration 文件生成到哪里
3. 使用哪种数据库
4. 数据库连接地址从哪里读取
```

---

### package.json scripts

需要加入：

```json
{
  "scripts": {
    "dev": "tsx src/index.ts",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate"
  }
}
```

解释：

```txt
npm run db:generate：根据 schema 生成 migration。
npm run db:migrate：把 migration 执行到 PostgreSQL。
```

---

## 七、Drizzle 验证命令

生成 migration：

```bash
npm run db:generate
```

执行 migration：

```bash
npm run db:migrate
```

进入数据库：

```bash
docker exec -it hono-sam-postgres psql -U app_user -d hono_sam_learning
```

查看所有表：

```sql
\dt
```

期望看到：

```txt
github_profiles
```

查看表结构：

```sql
\d github_profiles
```

退出：

```sql
\q
```

---

## 八、当前学习状态检查清单

```txt
[完成] Hono 本地服务启动
[完成] GET /health 返回 {"ok":true}
[完成] POST /github/profile 返回 GitHub 用户信息
[完成] Docker 可用
[完成] PostgreSQL 容器 hono-sam-postgres 正在运行
[完成] 可以进入 psql 并看到 hono_sam_learning=#
[下一步] 安装 Drizzle 并创建 github_profiles 表
```

---

## 九、AWS RDS + Lambda 部署故障复盘

这一节记录一次线上部署排查过程。最终现象是：

```txt
GET /profiles 最终成功返回 []
POST /github/profile 最终成功保存并返回 GitHub profile
```

这代表下面链路已经打通：

```txt
API Gateway
  -> Lambda / Hono
  -> Secrets Manager
  -> RDS PostgreSQL
  -> github_profiles
```

### 最终根因

本次问题的源头主要是代码和部署配置不匹配：

```txt
1. 代码最初假设 Secrets Manager 里有完整数据库连接信息。
2. 但 RDS 托管 Secret 实际只有 username/password，没有 host/port/dbname。
3. Lambda 环境变量最初没有补充 DB_HOST、DB_PORT、DB_NAME。
4. Lambda 连接 RDS PostgreSQL 时最初没有开启 SSL。
```

最终需要同时修复代码和配置：

```ts
const client = postgres(databaseUrl, {
  ssl: process.env.DB_SSL === 'true' ? 'require' : false,
})
```

```yaml
Environment:
  Variables:
    DATABASE_SECRET_ARN: !Ref DatabaseSecretArn
    DB_HOST: <your-rds-endpoint>.ap-northeast-1.rds.amazonaws.com
    DB_PORT: '5432'
    DB_NAME: appdb
    DB_SSL: 'true'
    AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1'
```

中途出现的 IAM `AccessDeniedException` 是排查过程中的阻塞问题，也需要修复，但不是最终导致数据库连接失败的核心根因。

### 问题 1：/profiles 返回 Internal Server Error

表面现象：

```txt
curl https://<api-id>.execute-api.ap-northeast-1.amazonaws.com/profiles
Internal Server Error
```

原因：

```txt
API Gateway 已经成功调用 Lambda，但 Lambda 内部执行失败。
Internal Server Error 只是外层结果，真正原因要去 CloudWatch Logs 看 Lambda 日志。
```

排查方法：

```bash
aws logs tail "/aws/lambda/<真实 Lambda 函数名>" --region ap-northeast-1 --since 5m
```

结论：

```txt
不要只看 curl 返回值。
线上 Lambda 报错必须看 CloudWatch 最新日志。
```

### 问题 2：Lambda 读取 Secrets Manager 被拒绝

日志现象：

```txt
AccessDeniedException:
not authorized to perform: secretsmanager:GetSecretValue
```

原因：

```txt
Lambda 的执行角色没有正确授权读取数据库 Secret。
template.yaml 里需要给 HonoApiFunction 的 Policies 增加 secretsmanager:GetSecretValue。
```

这属于部署权限阻塞：

```txt
如果没有这一步，Lambda 无法读取 username/password。
但权限修好后，后面又暴露出 Secret 字段缺失和 RDS SSL 配置问题。
```

正确配置：

```yaml
Policies:
  - AWSLambdaBasicExecutionRole
  - AWSLambdaVPCAccessExecutionRole
  - Statement:
      - Effect: Allow
        Action:
          - secretsmanager:GetSecretValue
        Resource: !Sub '${DatabaseSecretArn}*'
```

注意点：

```txt
Secrets Manager 的实际 ARN 末尾可能有随机后缀。
使用 !Sub '${DatabaseSecretArn}*' 可以避免 ARN 后缀不匹配。
!Sub 后面的字符串必须加引号，否则 CloudFormation 可能解析失败。
```

错误写法示例：

```yaml
Resource: !Sub ${DatabaseSecretArn}*
```

可能报错：

```txt
Unresolved resource dependencies [${DatabaseSecretArn}*]
```

验证 IAM 是否允许：

```bash
aws iam simulate-principal-policy \
  --policy-source-arn arn:aws:iam::<account-id>:role/<lambda-role-name> \
  --action-names secretsmanager:GetSecretValue \
  --resource-arns '<secret-arn>'
```

期望结果：

```txt
EvalDecision: allowed
```

### 问题 3：RDS 托管 Secret 不能直接编辑

现象：

```txt
This secret is managed by Amazon RDS (service ID: rds), and you must use that service to update it.
```

原因：

```txt
这个 Secret 是 RDS 托管的 Secret。
RDS 自动管理 username/password，不允许直接在 Secrets Manager 手动修改 Secret value。
```

实际影响：

```txt
RDS 托管 Secret 里可能只有 username 和 password。
它不一定包含 host、port、dbname。
```

本项目解决方案：

```txt
username/password 从 Secrets Manager 读取。
DB_HOST、DB_PORT、DB_NAME 放到 Lambda 环境变量。
```

template.yaml 中需要配置：

```yaml
Environment:
  Variables:
    DATABASE_SECRET_ARN: !Ref DatabaseSecretArn
    DB_HOST: <your-rds-endpoint>.ap-northeast-1.rds.amazonaws.com
    DB_PORT: '5432'
    DB_NAME: appdb
    DB_SSL: 'true'
    AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1'
```

代码中需要组合：

```ts
const host = secret.host || process.env.DB_HOST
const port = secret.port || Number(process.env.DB_PORT || 5432)
const dbname = secret.dbname || secret.database || process.env.DB_NAME || 'appdb'
```

### 问题 4：TypeError: Invalid URL

日志现象：

```txt
TypeError: Invalid URL
```

原因：

```txt
代码从 Secret 里读取 host、port、dbname，但 RDS 托管 Secret 只有 username/password。
导致拼出来的数据库连接串包含 undefined。
```

错误结果类似：

```txt
postgres://app_user:password@undefined:undefined/appdb
```

解决方式：

```txt
不要依赖 RDS 托管 Secret 提供 host/port/dbname。
在 Lambda 环境变量里提供 DB_HOST、DB_PORT、DB_NAME。
```

### 问题 5：RDS 拒绝非 SSL 连接

日志现象：

```txt
no pg_hba.conf entry for host "10.0.x.x", user "app_user", database "appdb", no encryption
```

原因：

```txt
Lambda 使用 postgres 驱动连接 RDS 时没有启用 SSL。
RDS PostgreSQL 要求加密连接，因此拒绝 no encryption 的连接。
```

本地 EC2 psql 能成功，是因为测试命令使用了：

```txt
sslmode=require
```

代码修复：

```ts
const client = postgres(databaseUrl, {
  ssl: process.env.DB_SSL === 'true' ? 'require' : false,
})
```

Lambda 环境变量：

```yaml
DB_SSL: 'true'
```

本地 Docker 开发不设置 DB_SSL，因此仍然走非 SSL：

```txt
DATABASE_URL=postgres://app_user:app_password@localhost:5432/hono_sam_learning
```

### 问题 6：Drizzle migration 没有把表建到 RDS

现象：

```sql
appdb=> \dt
Did not find any relations.
```

原因判断：

```txt
RDS 可以连接，但 github_profiles 表没有创建。
npm run db:migrate 执行时可能没有真正连到 RDS 目标库，或者 migration 记录与目标库状态不一致。
```

临时解决方式：

```txt
通过 EC2 psql 手动执行 drizzle/0000_xxx.sql 里的 CREATE TABLE。
```

验证方式：

```sql
\dt
```

期望看到：

```txt
github_profiles
```

后续建议：

```txt
后面需要把 RDS migration 做成稳定流程。
可选方案包括 Migration Lambda、GitHub Actions migration job、或正式的运维脚本。
```

### 本次排查关键结论

```txt
1. 本次最终根因是代码和配置不匹配，不是单纯的 AWS 服务故障。
2. RDS 托管 Secret 只提供 username/password，代码不能假设它一定包含 host/port/dbname。
3. DB_HOST、DB_PORT、DB_NAME 应通过 Lambda 环境变量提供。
4. RDS PostgreSQL 线上连接需要 SSL，Lambda 侧要配置 DB_SSL='true' 并在代码里启用 ssl: 'require'。
5. Internal Server Error 只是外层错误，真正原因必须看 CloudWatch。
6. Lambda 读 Secret 需要 IAM Role 显式允许 secretsmanager:GetSecretValue。
7. Lambda 在 VPC 私有子网中访问 RDS，需要 RDS 安全组允许 LambdaSecurityGroup 访问 5432。
8. EC2 跳板机只是调试工具，不是 Lambda 访问 RDS 的必需路径。
9. Resource: '*' 只能临时排查，成功后要收紧到指定 Secret ARN。
```

### 下次部署检查清单

```txt
[ ] template.yaml 中 DATABASE_SECRET_ARN 已配置
[ ] template.yaml 中 DB_HOST 已配置为 RDS Endpoint
[ ] template.yaml 中 DB_PORT='5432'
[ ] template.yaml 中 DB_NAME='appdb'
[ ] template.yaml 中 DB_SSL='true'
[ ] Lambda Policies 包含 secretsmanager:GetSecretValue
[ ] Secret ARN 使用真实 Secrets Manager ARN，不是 RDS ARN，也不是 Lambda ARN
[ ] 权限 Resource 不长期使用 '*'
[ ] RDS Security Group 允许 LambdaSecurityGroup 访问 5432
[ ] RDS appdb 中存在 github_profiles 表
[ ] CloudWatch 最新日志没有 AccessDeniedException
[ ] CloudWatch 最新日志没有 no encryption
[ ] /profiles 返回 [] 或数组数据
[ ] /github/profile 可以保存 GitHub profile
```

## AWS 持续收费资源与清理方法

这一节记录当前学习项目中可能持续产生费用的 AWS 资源。学习完成、当天不继续调试时，建议检查并清理。

### 1. NAT Gateway

作用：

```txt
让私有子网里的 Lambda 可以访问外网，例如 GitHub API。
```

为什么会收费：

```txt
NAT Gateway 即使没有请求，也可能按小时收费；有流量时还会按流量收费。
```

清理位置：

```txt
AWS Console -> VPC -> NAT gateways
```

清理方法：

```txt
找到 hono-sam-nat-gateway -> Actions -> Delete NAT gateway
```

注意：

```txt
删除 NAT Gateway 后，私有子网里的 Lambda 可能无法访问外网。
如果后面还要让 Lambda 调 GitHub API，需要重新创建或通过 SAM 重新部署。
```

### 2. RDS / Aurora PostgreSQL 数据库

作用：

```txt
保存 github_profiles 表和业务数据。
```

为什么会收费：

```txt
数据库只要存在，通常就会持续产生计算、存储、备份等费用。
Aurora Serverless v2 即使最小容量较低，也仍然可能产生费用。
```

清理位置：

```txt
AWS Console -> Aurora and RDS -> Databases
```

清理方法：

```txt
选择数据库 -> Actions -> Delete
```

学习项目建议：

```txt
如果数据不重要，可以不创建最终快照。
如果后面还想恢复数据，就创建最终快照。
```

注意：

```txt
删除数据库会删除线上数据。
删除前确认 github_profiles 里的数据是否还需要保留。
```

### 3. EC2 跳板机

作用：

```txt
进入 VPC 内部，用 psql 调试私有 RDS。
```

为什么会收费：

```txt
EC2 运行时会按实例时间收费；关联的 EBS 磁盘也可能收费。
```

清理位置：

```txt
AWS Console -> EC2 -> Instances
```

临时不用时：

```txt
选择实例 -> Instance state -> Stop instance
```

彻底不用时：

```txt
选择实例 -> Instance state -> Terminate instance
```

注意：

```txt
Stop 只是停止计算资源，EBS 磁盘通常还在，可能仍有少量存储费用。
Terminate 才是彻底删除实例。
```

### 4. Elastic IP

作用：

```txt
给 NAT Gateway 或 EC2 提供固定公网 IP。
```

为什么会收费：

```txt
Elastic IP 如果没有绑定到正在运行的资源，通常会产生费用。
```

清理位置：

```txt
AWS Console -> VPC -> Elastic IPs
```

清理方法：

```txt
确认没有被使用 -> Actions -> Release Elastic IP address
```

注意：

```txt
NAT Gateway 删除后，它使用的 Elastic IP 可能需要单独释放。
```

### 5. Secrets Manager

作用：

```txt
保存 RDS 的 username/password，Lambda 通过 Secret ARN 读取数据库凭证。
```

为什么会收费：

```txt
Secret 本身可能按月收费，读取次数也可能计费。
```

清理位置：

```txt
AWS Console -> Secrets Manager -> Secrets
```

清理方法：

```txt
选择对应 secret -> Actions -> Delete secret
```

注意：

```txt
如果 Secret 是 RDS 托管的，优先从 RDS 删除数据库。
RDS 删除后，相关托管 Secret 通常会一起处理或进入可删除状态。
```

### 6. CloudWatch Logs

作用：

```txt
保存 Lambda 运行日志，排查 Internal Server Error、权限错误、数据库连接错误。
```

为什么会收费：

```txt
日志写入和长期保存可能产生费用。
```

清理位置：

```txt
AWS Console -> CloudWatch -> Log groups
```

清理方法：

```txt
找到 /aws/lambda/hono-sam-github-crud-... -> Actions -> Delete log group
```

更推荐的做法：

```txt
给 Log group 设置较短保留期，例如 7 天。
```

### 7. API Gateway / Lambda

作用：

```txt
API Gateway 接收公网 HTTP 请求，Lambda 执行 Hono 应用。
```

为什么会收费：

```txt
主要按请求次数和执行时间收费。低频学习项目费用通常较低，但不是完全无风险。
```

清理方式：

```txt
使用 SAM 删除整个 stack：

sam delete --stack-name hono-sam-github-crud --region ap-northeast-1
```

注意：

```txt
sam delete 会删除由 SAM/CloudFormation 管理的资源。
如果 RDS、EC2、NAT Gateway 是手动创建的，可能需要去对应控制台单独删除。
```

### 最后清理检查清单

```txt
[ ] CloudFormation stack 已删除或确认继续保留
[ ] RDS / Aurora 数据库已删除或确认继续保留
[ ] NAT Gateway 已删除
[ ] Elastic IP 已释放
[ ] EC2 跳板机已 Stop 或 Terminate
[ ] Secrets Manager 中不需要的 Secret 已删除
[ ] CloudWatch Log group 已设置保留期或删除
[ ] S3 中 SAM artifacts bucket 不再需要的文件已清理
```
