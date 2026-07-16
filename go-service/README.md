# Go data service

Go 是项目的私有数据服务，负责全部 PostgreSQL CRUD、数据库 migration、GitHub Profile upsert 和个人介绍生成。前端不会直接调用 Go；本地由 Hono 访问 `localhost:3001`，AWS 中由 Lambda 通过 Cloud Map 私有 DNS 访问。

## 本地启动

根目录 `.env`：

```env
DATABASE_URL=postgres://app_user:app_password@localhost:5432/hono_sam_learning
DB_SCHEMA=public
GO_PORT=3001
GO_DB_MAX_CONNECTIONS=10
GO_SERVICE_BASE_URL=http://localhost:3001
GO_SERVICE_TIMEOUT_MS=5000
```

启动 Go；服务会自动执行尚未应用的版本化 migration：

```bash
npm run dev:go
```

再在另一个终端启动 Hono：

```bash
npm run dev
```

## 私有接口

```txt
GET    /internal/health
GET    /internal/ready
GET    /internal/profiles
GET    /internal/profiles/:id
POST   /internal/profiles
POST   /internal/profiles/upsert
PATCH  /internal/profiles/:id
DELETE /internal/profiles/:id
POST   /internal/profiles/:id/introduction
```

`health` 只检查进程存活，`ready` 会执行 PostgreSQL Ping。内部接口没有配置浏览器 CORS，并通过 VPC 安全组限制为仅允许 Hono Lambda 访问。

## 数据库 migration

migration 位于 `internal/database/migrations`，按文件名顺序执行。Go 会使用 PostgreSQL advisory lock 防止多个 ECS Task 同时迁移，并将已执行版本记录到 `_go_schema_migrations`。新增结构变更时创建新的 SQL 文件，不要修改已经部署过的 migration。

## AWS 数据库配置

本地优先使用 `DATABASE_URL`。AWS 环境不配置该变量时，Go 会使用：

```env
DATABASE_SECRET_ARN=<database-secret-arn>
AWS_REGION=ap-northeast-1
DB_HOST=<rds-endpoint>
DB_PORT=5432
DB_NAME=hono_sam_learning
DB_SCHEMA=public
DB_SSL=true
GO_PORT=8080
GO_DB_MAX_CONNECTIONS=10
```

`DB_NAME` 必须由 Secret 的 `dbname`/`database` 字段或环境变量明确提供，避免不同环境误连到同一个数据库。`DB_SCHEMA` 默认是 `public`；PR 环境使用 `pr_123` 这样的名称隔离数据。Go 通过 ECS Task Role 调用 Secrets Manager，不在代码或日志中保存数据库密码。GitHub Token 只由 Hono 使用，不会发送到 Go。

ECS、Cloud Map、IAM、RDS 和安全组目前是手工创建的共享基础设施，不由 `template.yaml` 管理。
