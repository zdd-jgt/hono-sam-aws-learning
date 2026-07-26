# AWS 资源归属与清理说明

部署区域：`ap-northeast-1`。

## 当前架构

```txt
Cloudflare Pages
  -> API Gateway
      -> Hono Lambda（私有子网）
          -> Cloud Map
              -> Go ECS Fargate（私有子网）
                  -> RDS PostgreSQL
                  -> Secrets Manager
GitHub Actions
  -> ECS Fargate 一次性迁移任务（私有子网）
      -> RDS PostgreSQL migration
      -> Secrets Manager
```

当前不使用 ALB。Go 的 8080 端口只允许 Lambda Security Group 访问；RDS 的 5432
端口只允许 Go Security Group 访问。迁移任务运行时复用 Go Security Group。

## `template.yaml` 管理的资源

- API Gateway HTTP API
- Hono Lambda
- Lambda 执行角色及基础日志/VPC 网卡权限
- API Gateway 调用 Lambda 的权限

执行 `sam delete` 只会删除以上资源。

## 手工创建的共享基础设施

- VPC、Internet Gateway、NAT Gateway、Elastic IP
- 公有子网、两个私有子网和路由表
- Lambda、Go、数据库三个 Security Group
- RDS PostgreSQL 和数据库子网组
- Secrets Manager Secret
- ECR Repository
- ECS Cluster、Task Definition、Service
- ECS Task Role、Execution Role
- Cloud Map Namespace 和 Service
- CloudWatch Logs 日志组

这些资源不会随 `sam delete` 自动删除，停止学习或销毁环境时必须单独检查。

## 公共 SAM 和 CDK 的共享资源边界

- CDK `mode=shared`：Preview Router HTTP API 和 Lambda。
- 公共 SAM `template.yaml`：正式 Hono API，以及共享 Schema 清理 Task Definition、
  migration Task Role、Execution Role 和日志组。

公共 SAM Stack 名为 `hono-sam-github-crud`。删除它会同时影响正式 API 和共享
清理 TaskDefinition，不能把它当作单个 PR 资源删除。

PR 有数据库 migration 时，工作流还会短暂创建
`hono-sam-pr-<PR号>-migration` Stack，在已有 ECS Cluster 和私有子网中运行一次
Fargate Task，任务结束后立即删除这个临时 Stack。

## 降低费用与回滚

1. 将 ECS Service 的期望任务数改为 0，停止 Fargate 计算费用。
2. 不再使用时删除 ECS Service、Cloud Map Service、日志组和空 ECS Cluster。
3. 确认数据库不再需要后删除 RDS、Secret 和数据库快照。
4. 最后删除 NAT Gateway、释放 Elastic IP，再删除网络资源。

删除 RDS、Secret、NAT Gateway 或网络会造成数据丢失或服务中断，执行前必须再次确认目标环境。

回滚方式是执行 cdk destroy HonoSamPreviewRouter 删除整组资源。

GitHub Actions 根据分支名生成预览环境；CDK 创建每个 PR 的 AWS 后端；ECS
Fargate 一次性任务在 VPC 中执行独立 Schema migration；Cloudflare 部署分支前端；
API Gateway HTTP API 根据 `X-Junigo-Deployment` Header 分发到对应 PR 后端。
