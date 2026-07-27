import { onRequest as __api___path___ts_onRequest } from "/Users/jgt/JGTCode/京城一灯36期/作业/20260627作业/hono-sam-aws-learning/frontend/functions/api/[[path]].ts"

export const routes = [
    {
      routePath: "/api/:path*",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api___path___ts_onRequest],
    },
  ]