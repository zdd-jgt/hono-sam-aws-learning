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
