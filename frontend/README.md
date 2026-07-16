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
