# 🚀 功能开发日志：SNS/SQS/DLQ 异步介绍生成

* **创建日期**：2026-07-22
* **当前状态**：🟡 本地实现完成，云端联调待执行

### 🎯 1. 当前目标

Profile 保存成功后发布 `profile.saved` 事件，由 SQS Worker 异步调用 Go 服务生成介绍；失败消息重试后进入 DLQ。

### 📊 2. 任务拆解与完成度

- [x] SNS Topic、SQS 队列、DLQ 和队列策略
- [x] Profile 保存后的 best-effort 发布
- [x] Worker 的部分失败响应和事件校验
- [x] 单元测试覆盖事件构造与失败重试边界
- [x] Worker 30 秒超时配套 180 秒可见性，连续失败 5 次进入 DLQ
- [x] `EnableProfileEventsMessaging` 独立开关，默认关闭整条消息链路

**完成度拆分**：本地代码/模板 `100%`；云端消息链路联调 `0%`。

### 🚧 3. 技术卡点与踩坑记录

SNS 发布失败不会回滚 Profile 主写入；Worker 只返回失败的 messageId，成功消息不会重复消费。

### ✅ 4. 验证结果

类型检查、Node/Go 测试、`sam validate --lint` 和干净目录 `sam build` 已通过；
真实 SNS/SQS/DLQ 消费链路待部署后验证。

### 💰 5. 成本与费用

`EnableProfileEventsMessaging=false` 时不创建 SNS、SQS、DLQ 或 Worker；
以后确认费用后改为 `true` 即可部署。已启用后再关闭会删除队列和
Worker，可能丢失尚未处理的消息，所以关闭前必须单独确认。
