# 🚀 功能开发日志：AWS Synthetics 巡检

* **创建日期**：2026-07-22
* **当前状态**：🟡 本地实现完成，云端验收待执行

### 🎯 1. 当前目标

提供可选的 CloudWatch Synthetics readiness 巡检，验证
`API Gateway -> Hono Lambda -> Go ECS -> PostgreSQL` 技术链路。

### 📊 2. 任务拆解与完成度

- [x] 模板参数和关闭条件
- [x] `/ready` 技术检查、巡检脚本、执行角色和失败告警
- [x] 默认关闭以避免意外费用

**完成度拆分**：本地代码/模板 `100%`；云端创建与运行验收 `0%`。

### 🚧 3. 技术卡点与踩坑记录

巡检不是免费健康检查；模板默认 `EnableSyntheticsCanary=false`。巡检直接访问
API Gateway 的 `/ready`，不会登录页面或读取用户 Profile 数据，避免在脚本中保存账号密码。

### ✅ 4. 验证结果

类型检查、单元测试、`sam validate --lint` 和干净目录 `sam build` 已通过；真实巡检尚未创建，
还需要在云端确认 Canary 首次运行、S3 产物和失败告警。

### 💰 5. 成本与费用

模板默认关闭；是否已有同名云端资源应以 AWS 控制台或 CLI 查询为准。
启用后按巡检执行次数、S3、日志和 CloudWatch Alarm 计费。
Artifact Bucket 采用保留策略，删除 Stack 后需要人工确认保留期限，再清空并删除
`hono-sam-api-health` Bucket，避免非空 S3 Bucket 让 Stack 删除失败。
