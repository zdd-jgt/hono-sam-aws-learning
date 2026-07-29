# Frontend

独立的 React + TypeScript + Vite 前端。浏览器只调用 Hono，不直接访问 VPC 内的 Go 数据服务。

## 本地启动

先在项目根目录分别启动 Go 和 Hono：

```bash
npm run dev:go
npm run dev
```

再启动前端：

```bash
npm run dev --prefix frontend
```

`frontend/.env`：

```env
VITE_API_BASE_URL=/api
VITE_API_PROXY_TARGET=http://localhost:3000
```

访问 `http://localhost:5173`。Vite 只把 `/api/*` 转发到 Hono `3000`；个人介绍也先调用 Hono，再由 Hono 调用 Go。

部署到 Cloudflare Pages 时，前端继续使用同源的 `VITE_API_BASE_URL=/api`。Pages Function 需要配置：

```txt
SHARED_API_BASE_URL=https://<共享 HTTP API ID>.execute-api.ap-northeast-1.amazonaws.com
PREVIEW_DEPLOYMENT_KEY=feature-20260711
```

`PREVIEW_DEPLOYMENT_KEY` 每个 PR 不同，Pages Function 会把它写入 `X-Junigo-Deployment`。不要配置 Go 的地址，因为 Go 服务不对公网开放。

## 性能监控 SDK

前端通过 `vendor/diwang-sdk-0.1.0.tgz` 离线安装 `@diwang/sdk`，不依赖本机绝对路径或公开 npm 仓库。

AWS Ingest Stack 部署完成后，在 Cloudflare Pages 的 Production 环境中配置：

```txt
VITE_PERFORMANCE_LOG_URL=https://<API ID>.execute-api.ap-northeast-1.amazonaws.com/production/v1/collect
```

- `projectId` 固定为 `hono-sam-aws-learning`。
- 性能日志采样率为 10%，错误日志保持采集。
- Cloudflare 自动使用 `CF_PAGES_COMMIT_SHA` 作为监控版本。
- 接收地址缺失或无效时 SDK 不启动，也不会阻断页面。
