# 辰光 Agent 平台模块实施计划总览

> **依据文档**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md)  
> **计划性质**：模块级实施计划，只描述任务、文件、接口、测试与验收，不包含实现代码  
> **执行方式**：按本索引的顺序逐模块执行；每个计划内部使用 TDD 与频繁提交  
> **编写日期**：2026-12-02

---

## 1. 计划范围

### 1.1 本期纳入计划的模块

| 计划文件 | 模块 | V3 依据 | 依赖 | 交付物 |
|---|---|---|---|---|
| `rbac-core-plan.md` | RBAC 核心（权限目录、权限依赖、401/403、审计） | 6.4、6.5 | 无 | 统一权限判定与异常基础 |
| `migration-plan.md` | 数据库迁移与预置数据 | 6.7 | rbac-core | 新字段、目录同步、旧码迁移、operator 重置 |
| `auth-plan.md` | 认证 | 3.5、6.5.4 | rbac-core、migration | 登录身份、`/auth/me`、401 |
| `user-plan.md` | 用户 | 6.5.3、6.5.5、6.5.8 | rbac-core、migration、auth | 用户 CRUD 的 RBAC 化、角色必选、列表返回角色 |
| `role-plan.md` | 角色 | 6.4.6-6.4.9、6.5.8 | rbac-core、migration | 系统角色保护、权限分配子集/依赖校验 |
| `permission-plan.md` | 权限 | 6.4.4-6.4.5 | rbac-core、migration | 只读权限目录、元信息编辑 |
| `provider-plan.md` | 供应商 | 6.5.3 | rbac-core、migration | 6 个接口的权限接入与测试 |
| `model-plan.md` | 模型 | 6.5.3 | rbac-core、migration | 5 个接口的权限接入与测试 |
| `prompt-plan.md` | Prompt | 6.5.3 | rbac-core、migration | 8 个接口的权限接入与测试 |
| `knowledge-plan.md` | 知识库 | 6.5.3 | rbac-core、migration | 15 个接口的权限接入与测试 |
| `tool-plan.md` | 工具 | 6.5.3 | rbac-core、migration | 8 个接口的权限接入与测试 |
| `agent-plan.md` | Agent | 6.5.3 | rbac-core、migration | 10 个接口的权限接入与测试 |
| `frontend-rbac-plan.md` | 前端认证与权限 | 4.6、6.6 | auth、user、role、permission | 身份状态、菜单/路由/按钮、403 |
| `acceptance-plan.md` | 跨模块验收 | 6.8 | 全部 | 权限矩阵测试与端到端验收 |

### 1.2 明确不在本期计划的模块

V3 的 6.10.3 明确以下模块为后续版本；本计划不为它们编写空计划，避免与 V3 范围冲突：

| 模块 | 原因 | 后续处理 |
|---|---|---|
| 对话日志（conversation） | 后端接口未实现，V3 仅保留 `conversation:read` 前端可见性 | 另行立项，先补 schema/API 再写计划 |
| 数据统计 / 工作台（analytics/dashboard） | 后端接口未实现 | 另行立项 |
| API Key | 后端接口未实现 | 另行立项 |
| 审计日志页面 / 审计表 | 本期只做结构化日志 | 审计中心立项时编写 |
| 告警规则 | 后端接口未实现 | 另行立项 |
| 系统配置 | 后端接口未实现 | 另行立项 |
| 验证码（captcha） | 已实现且 V3 无变更 | 由 `acceptance-plan.md` 覆盖公开白名单验证 |

---

## 2. 执行顺序与并行建议

1. `rbac-core-plan` — 权限目录、权限依赖、401/403、审计基础；
2. `migration-plan` — 字段、目录同步、旧码迁移、operator 重置；
3. `auth-plan` — 登录身份、`/auth/me`；
4. `user-plan` / `role-plan` / `permission-plan` — 用户、角色、权限治理；
5. `provider` / `model` / `prompt` / `knowledge` / `tool` / `agent` — 业务模块鉴权接入，可并行；
6. `frontend-rbac-plan` — 身份、菜单、路由、按钮、403；
7. `acceptance-plan` — 70 接口矩阵与端到端验收。

说明：

- **rbac-core 必须先做**：权限目录、权限依赖、401/403 异常是全部模块的共同基础。
- **migration 紧随其后**：业务模块与前端都依赖 `roles.is_system`、`permissions.module` 等字段。
- **auth 先于 user/role/permission**：登录身份与 `/auth/me` 是前端和治理逻辑的输入。
- **business 模块之间无强依赖**：可在 core/migration 完成后并行；每个模块只加权限依赖与测试。
- **frontend-rbac 在 auth/user/role/permission 后**：需要真实登录响应与权限接口。
- **acceptance 最后**：覆盖 70 个接口 × 四类账号的矩阵，以及前端手工验收。

---

## 3. 全局约束（所有计划共同遵守）

| 编号 | 约束 | 说明 |
|---|---|---|
| C-01 | 只写计划，不写实现代码 | 本文档中的函数/接口用名称、输入、输出、行为描述；不使用代码块 |
| C-02 | 权限码唯一事实来源 | 52 个生效码 + 8 个预留码，来自 V3 6.4.4/6.4.5；代码、数据库、前端三处一致 |
| C-03 | 默认拒绝 | 未登录 401；已登录无权限 403；不得静默放行 |
| C-04 | 401/403 契约 | 401/403 使用 HTTP 状态 + 响应体 code；400/409 使用 HTTP 200 + 业务码 |
| C-05 | 超管绕过 | `is_superuser=true` 且 `is_active=true` 绕过权限校验 |
| C-06 | 权限实时性 | 每次请求查库读取角色与权限；不把权限写进 token |
| C-07 | 前端不替代后端 | 菜单/按钮隐藏只是体验优化；后端必须兜底 |
| C-08 | 不按角色名判断 | 前端统一用 `hasPermission`，禁止 `role === 'admin'` |
| C-09 | 不记录敏感信息 | 禁止日志输出 token、密码、验证码明文；移除现有 token 打印 |
| C-10 | 不破坏 admin 演示 | admin 业务 CRUD 0 回归；有意变更（权限 CRUD 下线、系统角色保护、401/403）除外 |
| C-11 | 迁移可重复 | 预置数据同步幂等；迁移前备份；失败回滚 |
| C-12 | 测试先行 | 每个任务先写失败测试/验收断言，再实现，再验证，再提交 |
| C-13 | 提交粒度 | 每个任务一个可回滚提交；提交信息使用中文单行摘要 |
| C-14 | 文档同步 | 权限码、接口、角色矩阵变更必须同步更新 V3 与对应计划 |

---

## 4. 计划文档的统一结构

每个模块计划包含：

1. **标题与依据**：模块、V3 章节、依赖计划。
2. **目标与架构**：一两句话说明本模块交付什么。
3. **全局约束**：引用本索引 C-01 至 C-14，并补充模块特有约束。
4. **Review Focus**：该模块最容易出错的 3-5 个输入/边界，以及期望行为。
5. **现状与范围**：已有文件、接口、表结构；本期只做什么、不做什么。
6. **文件结构**：创建/修改的文件与职责。
7. **任务列表**：每个任务含文件、接口（消费/产出）、步骤（失败测试 → 运行 → 实现 → 运行 → 提交）。
8. **验收清单**：可直接勾选的验收项。
9. **风险与备注**：迁移、兼容、性能、回滚。

---

## 5. 任务完成定义（Definition of Done）

一个任务只有同时满足以下条件才算完成：

- [ ] 失败测试或验收断言已写，并在实现前运行失败；
- [ ] 实现后目标测试通过；
- [ ] 相关既有测试未回归；
- [ ] 权限码/接口/前端入口三处一致；
- [ ] 未泄露 token/密码/验证码；
- [ ] 已提交，提交信息能说明本任务；
- [ ] 若改变接口契约，已同步 V3 对应章节。

一个模块计划完成的条件：

- [ ] 计划内所有任务完成；
- [ ] 模块验收清单全部勾选；
- [ ] `acceptance-plan.md` 中该模块的矩阵行通过；
- [ ] 前端对应页面可见性符合 `frontend-rbac-plan.md`。

---

## 6. V3 章节覆盖矩阵

| V3 章节 | 覆盖计划 |
|---|---|
| 3.2 API 路由总览 | 各模块计划、acceptance |
| 3.5 认证与鉴权 | rbac-core、auth |
| 3.6 数据库关系 | migration、各模块计划 |
| 4.5 API 客户端 | frontend-rbac |
| 4.6 认证与权限状态 | frontend-rbac |
| 5.1-5.2 数据模型 | migration、各模块计划 |
| 5.5 RBAC 数据模型增量 | migration |
| 6.4 权限模型 | rbac-core、migration |
| 6.4.9 权限依赖 | role、permission |
| 6.5 后端鉴权 | rbac-core、auth、user、role、permission、business 模块 |
| 6.5.3 接口映射 | 各模块计划、acceptance |
| 6.5.5 Schema 增量 | auth、user、role、permission |
| 6.5.6 错误码 | rbac-core、frontend-rbac |
| 6.5.8 防越权 | user、role |
| 6.5.9 审计日志 | rbac-core、auth、user、role、permission |
| 6.6 前端权限 | frontend-rbac |
| 6.7 迁移 | migration |
| 6.8 验收 | acceptance |
| 6.10 范围边界 | 本索引、acceptance |
| 7.1-7.3 开发规范 | 所有计划的任务步骤与提交约定 |

---

## 7. 使用方式

1. 先读本索引与 V3 第 6 章；
2. 按执行顺序选择下一个未完成的模块计划；
3. 用 `subagent-driven-development` 或 `executing-plans` 逐任务执行；
4. 每个任务严格按“失败测试 → 实现 → 通过 → 提交”；
5. 模块完成后先跑该模块验收，再进入下一模块；
6. 全部模块完成后执行 `acceptance-plan.md`。

> 本索引与各模块计划只描述实现决策，不包含代码。具体函数体、类定义、JSX/TSX 由执行者按接口与测试编写。
