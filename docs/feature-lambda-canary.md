# 🚀 功能开发日志：Lambda API Canary 灰度发布

* **创建日期**：2026-07-22
* **当前状态**：🟡 本地实现完成，真实灰度验收待执行

### 🎯 1. 当前目标

为 Hono Lambda 提供 10% 流量、5 分钟观察窗口的可选灰度发布，并在错误告警时回滚。

### 📊 2. 任务拆解与完成度

- [x] AutoPublishAlias 与 Canary10Percent5Minutes
- [x] Lambda Errors 与 Hono 自定义 HTTP 5xx 双告警作为回滚门禁
- [x] 参数默认关闭

**完成度拆分**：本地代码/模板 `100%`；真实流量切换与自动回滚验收 `0%`。

### 🚧 3. 技术卡点与踩坑记录

灰度发布需要 CodeDeploy、Lambda、API Gateway 和 CloudWatch 权限。Hono 会把
业务异常格式化为 HTTP 500，因此不能只观察 Lambda Errors。Hono 在 Lambda
环境中把 5xx 上报为 `HonoSam/Http5xx`，避免 API Gateway 告警与 Alias、
CodeDeploy 之间形成 CloudFormation 循环依赖。当前 SAM 转换器要求
`DeploymentPreference.Alarms` 是静态列表，
因此两个告警会随 Stack 创建；开关关闭时只禁用告警动作。

### ✅ 4. 验证结果

类型检查、单元测试、`sam validate --lint` 和干净目录 `sam build` 已通过；
真实灰度发布仍待执行，
不能宣称已完成 10% 流量切换或自动回滚验证。

### 💰 5. 成本与费用

部署 Stack 后会创建两项 CloudWatch Alarm，即使灰度关闭也可能产生 Alarm 费用；
启用灰度后还可能产生 CodeDeploy、Lambda 与日志费用。是否已有云端资源应以
AWS 查询为准。
