# 🚀 功能开发日志：Go ECS 应用层灰度

* **创建日期**：2026-07-23
* **负责角色/人**：全栈 / AWS 架构学习
* **当前状态**：[ ] 规划中 / [x] 开发中 / [ ] 已完成 / [ ] 已挂起

---

### 🎯 1. 当前目标 (Goal)

* **业务/技术目标**：不增加 ALB，由已鉴权的 Hono Lambda 在 Go stable 和 Go canary 之间进行稳定哈希分流。
* **安全目标**：默认 `0%` 灰度；异步 SQS Worker 与 `/ready` 始终走 stable；写请求不自动回退重放。

---

### 📊 2. 任务拆解与完成度 (Tasks & Progress)

- [x] **Task 1**：实现 `stable/canary` 地址解析、0-100 比例校验和稳定哈希分桶。
- [x] **Task 2**：将 Profile CRUD 和 GitHub upsert 接入灰度路由，支持已鉴权管理员使用 `X-Go-Deployment` 验证指定版本。
- [x] **Task 3**：将 readiness 和 SQS Worker 固定到 stable。
- [x] **Task 4**：新增 CDK `mode=go-canary` 模板，只引用现有共享基础设施。
- [ ] **Task 5**：人工确认 AWS 费用与 IAM 后，构建不可变镜像并部署 Canary ECS Service。
- [ ] **Task 6**：线上执行 `0% -> 指定 Header -> 5% -> 10% -> 100% -> 0%` 与回滚演练。

* **总体完成度**：`67%` (4/6)

---

### 🚧 3. 技术卡点与踩坑记录 (Blockers & Lessons Learned)

#### 卡点 1：Cloud Map 不能按版本精确分配 90/10

* **原因**：Cloud Map 的 DNS 加权路由对同一 Service 中各实例使用相同权重，不能将一个版本配成 10%。
* **解决方案**：创建 `go` 和 `go-canary` 两个 Cloud Map Service，由 Hono 根据比例和哈希选择目标。

#### 卡点 2：灰度写请求失败时不能盲目回退

* **风险**：Canary 已经写库但响应超时时，再调用 stable 会重复写入。
* **解决方案**：当前不做跨版本自动 fallback；后续如需重试，先引入 `Idempotency-Key`。

#### 卡点 3：新旧 Go 共享 RDS `public` Schema

* **风险**：破坏性 migration 会让 stable 在灰度期间立即故障。
* **解决方案**：必须使用 expand/contract：先增加兼容结构，完成全量切换后再在后续版本删除旧结构。

---

### ✅ 4. 验证结果 (Validation & Testing)

* **TypeScript 类型检查**：`npm run typecheck` 通过。
* **Node 单元测试**：`npm run test:unit` 通过，共 `20/20`；包括灰度分桶、缺少 Canary 地址、非法比例和 readiness 固定 stable。
* **Go 全量测试**：`GOCACHE=/private/tmp/hono-sam-go-build-cache go -C ./go-service test ./...` 通过。
* **CDK 编译**：`npm --prefix infra run build` 通过。
* **SAM 模板验证**：`sam validate --lint` 返回有效模板；沙箱仅阻止 SAM CLI 写入用户级 metadata，不影响模板结论。
* **SAM 构建**：`PATH="$PWD/node_modules/.bin:$PATH" sam build` 成功，Hono API 与异步 Worker 均完成 esbuild 打包。
* **CDK 模板验证**：使用虚拟 context 执行 `cdk synth -c mode=go-canary` 通过；合成产物包含 Canary ECS Service、Task Definition、Cloud Map Service 和日志组，且 `DesiredCount=0`。
* **AWS 线上验证**：未执行。当前没有因本功能创建 Canary ECS Service，也没有切换真实流量。

---

### 💰 5. 成本与费用 (Cost & Resources)

* **当前新增费用**：`0`（本轮只修改本地代码与模板）。
* **部署后新增成本**：Canary `desiredCount=1` 期间增加一份 Fargate CPU/内存运行费、CloudWatch Logs 写入与 ECR 镜像存储。
* **控制方式**：灰度结束后将 `desiredCount` 设为 `0` 或删除 Canary Stack；本阶段不增加 ALB。
