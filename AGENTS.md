# 游戏人间 · 服务器开发规则

- 先读 README.md 和 .collab/tickets/T-017.md，再读 .handoff/tasks/120项升级/服务器接手.md 及验收清单。
- 从 main 创建 feat/t-017，依工单白名单实施。并行修改前检查分支与工作区状态。
- 保留旧 ID 和备份，使用现有原生 JavaScript 和 UMD 架构。提交前运行 node --test、JavaScript 语法检查及 git diff --check。
- 本仓库公开。运行时配置、凭据、真实个人数据、备份和原始试用记录存于授权环境。发布只按工单和用户授权执行。
- 原 Windows 范围门禁由原工作区独立运行。Ubuntu 执行者交脱敏测试证据并更新说明书与版本 HTML，交独立主驾驶验收。
