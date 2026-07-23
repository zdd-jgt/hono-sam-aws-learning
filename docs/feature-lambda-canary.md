# 🚀 功能开发日志：Lambda API Canary 灰度发布

* **创建日期**：2026-07-22
* **当前状态**：🟡 本地实现完成，真实灰度验收待执行

### 🎯 1. 当前目标

为 Hono Lambda 提供 10% 流量、5 分钟观察窗口的可选灰度发布，并在错误告警时回滚。

### 📊 2. 任务拆解与完成度

- [x] AutoPublishAlias 与 Canary10Percent5Minutes
- [x] Lambda Errors 与 Hono 自定义 HTTP 5xx 双告警作为回滚门禁
- [x] 参数默认关闭
- [x] `EnableApiAlarms` 独立开关；启用 Lambda 灰度时自动强制创建告警

**完成度拆分**：本地代码/模板 `100%`；真实流量切换与自动回滚验收 `0%`。

### 🚧 3. 技术卡点与踩坑记录

灰度发布需要 CodeDeploy、Lambda、API Gateway 和 CloudWatch 权限。Hono 会把
业务异常格式化为 HTTP 500，因此不能只观察 Lambda Errors。Hono 在 Lambda
环境中把 5xx 上报为 `HonoSam/Http5xx`，避免 API Gateway 告警与 Alias、
CodeDeploy 之间形成 CloudFormation 循环依赖。当前 SAM 转换器要求
`DeploymentPreference.Alarms` 必须保持列表结构，因此条件需要放到列表成员上，
不能用 `!If` 包住整个数组。灰度与告警都关闭时不再创建告警。

### ✅ 4. 验证结果

类型检查、单元测试、`sam validate --lint` 和干净目录 `sam build` 已通过；
真实灰度发布仍待执行，
不能宣称已完成 10% 流量切换或自动回滚验证。

### 💰 5. 成本与费用

`EnableApiAlarms=false` 且 `EnableCanaryDeployment=false` 时不创建两项告警；
打开其中任一需要确认 CloudWatch Alarm、CodeDeploy、Lambda 和日志费用。
