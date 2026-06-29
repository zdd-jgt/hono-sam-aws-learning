# AGENTS.md

## 项目定位

- 本项目是 Hono + Drizzle + PostgreSQL + AWS SAM 的学习项目。
- 目标是理解本地开发、Lambda 部署、VPC、RDS、Secrets Manager 和 GitHub Actions 自动部署。

## 开发规则

- 开发时需要的配置参数只写到 `.env` 中作为占位或本地配置。
- 不要把真实密钥、Token、数据库密码、AWS 凭证写进代码、README、日志或提交记录。
- 新增需要环境变量的功能时，同时在文档中说明变量名和用途。
- 本地开发优先使用 Docker PostgreSQL 和 `.env` 中的 `DATABASE_URL`。
- AWS 环境后续应通过 Secrets Manager 获取数据库凭证。

## 安全规则

- 不保存 GitHub Personal Access Token 到数据库。
- 不提交 `.env`、AWS Access Key、AWS Secret Access Key、GitHub Token 或数据库密码。
- 涉及 AWS 付费资源、权限变更、公开访问规则变更时，先明确说明风险再继续。

## AWS 资源提醒

- NAT Gateway、RDS、Secrets Manager、CloudWatch Logs、API Gateway 和 Lambda 都可能产生费用。
- 学习结束后如不继续使用，应删除不需要的 AWS 资源，避免持续计费。
