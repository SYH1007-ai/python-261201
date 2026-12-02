# 跨模块验收实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：用统一的账号、权限与接口矩阵，证明 70 个需权限接口、401/403/200 行为、治理规则、迁移与前端可见性全部符合 V3 第 6.8 节。  
> **架构**：pytest 参数化矩阵覆盖所有接口；共享 fixture 构造 admin/operator/viewer/无角色/匿名；前端以手工验收清单补充；最终输出验收记录。  
> **技术栈**：pytest、pytest-asyncio、FastAPI TestClient/httpx、SQLite 测试库、手工浏览器验收。  
> **依赖**：全部模块计划。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.8、6.5.3、6.6.6。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 矩阵必须覆盖 **70 个需权限接口**，不能只抽测。
- 每个接口至少验证：匿名 401、无权限 403、有权限 200/404。
- 不得出现 500；不得把 403 返回成 401；不得把 401 返回成 200。
- 测试必须使用独立临时数据库；不得污染 `chenguang.db`。
- 前端验收必须 `VITE_USE_MOCK=false`；Mock 只用于开发。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 70 个接口矩阵漏一个 | 覆盖率测试失败 |
| 某接口匿名返回 200/500 | 矩阵测试失败 |
| 无权限访问不存在资源 | 403 优先，不泄露存在性 |
| 有权限访问不存在资源 | 404，不误报 403 |
| 超管无角色 | 全部通过 |
| 禁用用户持旧 token | 401 |
| 测试数据串库 | 每个测试独立事务/临时库 |
| 前端 403 | 不退出登录，进入 403 页 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| 后端测试 | 有 JWT/密码/异步/上传测试 | 增加 RBAC 矩阵 |
| 测试 fixture | 无统一 RBAC 账号 | 新增 conftest fixture |
| 前端测试 | 无运行器 | 手工清单 |
| 验收记录 | 无 | 本计划末尾记录 |

**不在本计划**：新增功能；性能压测；安全渗透测试。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 创建/修改 | `test/conftest.py` | 临时库、会话、账号、token、角色 fixture |
| 创建 | `test/test_rbac_acceptance.py` | 接口矩阵、身份、治理、回归 |
| 修改 | `docs/design/plans/acceptance-plan.md` | 勾选验收记录 |
| 参考 | 各模块 `test/test_*_rbac.py` | 模块级测试 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 产出 | `rbac_env` fixture | 无 | 临时库 + 60 权限 + admin/operator/viewer/无角色用户 |
| 产出 | `client` fixture | 无 | 测试客户端 |
| 产出 | `auth_headers(user_key)` | 无 | 对应账号的 Bearer 头 |
| 产出 | `ENDPOINT_MATRIX` | 无 | 70 个接口 + 方法 + 权限码 + 资源 |
| 产出 | `test_endpoint_matrix` | 无 | 参数化 70 接口 × 角色 |
| 产出 | `test_governance_rules` | 无 | 自锁/越权/系统角色 |
| 产出 | `test_identity_endpoints` | 无 | 登录/me |

---

## Task 1: 测试环境与账号 Fixture

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建/修改 | `test/conftest.py` | 临时库、权限、账号 |
| 测试 | `test/test_rbac_acceptance.py` | fixture 自检 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_fixture_creates_expected_accounts`，断言：

1. 临时库使用独立 SQLite 文件，测试结束删除；
2. 权限目录 60 个；
3. 角色包含 admin/operator/viewer；
4. 用户包含 admin（超管）、operator、viewer、norole；
5. 每个用户可以签发有效 token；
6. 测试间数据隔离。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_acceptance.py::test_fixture_creates_expected_accounts -v`  
预期：FAIL，fixture 不存在。

- [ ] **Step 3: 实现 Fixture**

- 使用临时目录 SQLite，创建表并写入目录/角色/用户；
- 复用 `migration-plan` 的同步逻辑，避免手写权限；
- 提供 `auth_headers` 工厂，按账号签发 token；
- 提供 `client`，依赖覆盖 `get_db`；
- 提供 `norole` 用户（不分配角色）；
- 确保测试结束回滚/删除。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_acceptance.py::test_fixture_creates_expected_accounts -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 验收测试夹具`

---

## Task 2: 70 个接口矩阵定义

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `test/test_rbac_acceptance.py` | `ENDPOINT_MATRIX` |
| 测试 | 同上 | 覆盖率 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_endpoint_matrix_covers_70`，断言：

1. 矩阵恰好 70 项；
2. 每项包含方法、路径、权限码、是否仅登录；
3. 权限码全部属于目录；
4. 与 V3 6.5.3 的模块数量一致：用户 7、角色 7、权限 4、供应商 6、模型 5、Prompt 8、知识库 15、工具 8、Agent 10；
5. 不含 `/users/me`、`/auth/me`、公开白名单。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_acceptance.py::test_endpoint_matrix_covers_70 -v`  
预期：FAIL。

- [ ] **Step 3: 定义矩阵**

按 6.5.3 逐项录入。每项包含：方法、路径模板、权限码、资源 id 占位策略（用 fixture 预置的 id）。路径使用真实前缀 `/api/v1`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_acceptance.py::test_endpoint_matrix_covers_70 -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 70 接口验收矩阵`

---

## Task 3: 匿名 401 与权限 403/200 矩阵

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_rbac_acceptance.py` | 参数化执行 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加参数化测试 `test_endpoint_matrix`，对每个接口执行：

1. 匿名 → 401；
2. 无角色用户 → 403；
3. viewer → 读接口 200、写接口 403；
4. operator → 业务接口 200、系统管理 403；
5. admin → 200 或业务 4xx（不得 500）；
6. 超管（无角色）→ 200；
7. 不存在的资源 id → 有权限 404、无权限 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_acceptance.py::test_endpoint_matrix -v`  
预期：逐接口失败，暴露未接入模块。

- [ ] **Step 3: 修正实现**

只修正对应模块的权限依赖；不修改测试期望来迁就实现。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_acceptance.py::test_endpoint_matrix -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 70 接口权限矩阵通过`

---

## Task 4: 登录身份与 `/auth/me`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_rbac_acceptance.py` | 身份契约 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_login_identity_contract`、`test_auth_me_contract`、`test_login_failure_codes`，断言：

1. 登录响应含 access_token/token_type/user/roles/permissions；
2. 权限并集去重；超管 60；无角色空；
3. `/auth/me` 与登录身份一致；
4. 登录失败仍为 HTTP 200 + 10001-10004；
5. token 不写权限。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_acceptance.py -k "identity_contract or login_failure" -v`  
预期：FAIL。

- [ ] **Step 3: 修正实现**

只修正 auth 模块，不改测试期望。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_acceptance.py -k "identity_contract or login_failure" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 登录身份契约验收`

---

## Task 5: 治理规则验收

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_rbac_acceptance.py` | 自锁/越权 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_governance_rules`，覆盖：

1. 创建用户未选角色 → HTTP 200 + 400；
2. 删除自己 → 403；
3. 删除最后一个超管 → 403；
4. 删除系统角色 → 403；
5. 删除被引用自定义角色 → 409；
6. 非超管授予 admin 角色 → 403；
7. 非超管授予超集 → 403；
8. admin 角色权限不可改 → 403；
9. 写权限缺 read 依赖 → 400；
10. 修改 code → 400；
11. 权限变更后下一次请求立即生效：移除 `agent:read` 后 `GET /agents` 变 403，无需重新登录；
12. 用户 `is_active=false` 后旧 token 访问 → 401。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_acceptance.py::test_governance_rules -v`  
预期：FAIL。

- [ ] **Step 3: 修正实现**

只修正 user/role/permission 模块。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_acceptance.py::test_governance_rules -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 治理规则验收`

---

## Task 6: 迁移与目录一致性验收

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_rbac_acceptance.py` | 迁移结果 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_migration_result`，断言：

1. 迁移后 permissions 表 60 个，无 `user:update`；
2. admin 60 权限；
3. operator/viewer 矩阵符合 V3；
4. 旧码已消失；
5. 测试库只读场景下不修改生产数据。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_acceptance.py::test_migration_result -v`  
预期：FAIL。

- [ ] **Step 3: 修正迁移**

只修正 migration 模块。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_acceptance.py::test_migration_result -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 迁移结果验收`

---

## Task 7: 前端手工验收

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 验收 | 浏览器 | 四类账号 |

**步骤**

- [ ] **Step 1: 启动真实后端与前端**

`VITE_USE_MOCK=false`，准备 admin/operator/viewer/无角色账号。

- [ ] **Step 2: 执行 FE-01 至 FE-15**

按 V3 6.8.2 逐项验收，记录结果。

- [ ] **Step 3: 重点检查**

1. 登录/刷新/退出；
2. 401 跳登录、403 不退出；
3. 直接 URL 无权限 → 403；
4. 菜单/路由/按钮一致；
5. 用户角色必选、列表角色；
6. 角色系统标识/admin 锁定；
7. 权限页无新增/删除；
8. 构建与 Lint。

- [ ] **Step 4: 记录结果**

在本计划末尾勾选；失败项回到对应模块计划修正。

- [ ] **Step 5: 提交**

提交信息：`前端 RBAC 手工验收记录`

---

## Task 8: 最终回归与验收报告

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | 全量 pytest | 回归 |
| 文档 | 本计划 | 验收结论 |

**步骤**

- [ ] **Step 1: 运行后端全量测试**

运行：`pytest -v`  
预期：全部 PASS；记录跳过项及原因（如 MinIO 不可用）。

- [ ] **Step 2: 运行前端构建与 Lint**

运行：`npm run build`、`npm run lint`  
预期：通过。

- [ ] **Step 3: 对照 V3 6.8 逐项勾选**

后端 BE-01 至 BE-30、前端 FE-01 至 FE-15。

- [ ] **Step 4: 输出结论**

在本计划末尾填写：通过项、失败项、阻塞项、环境说明、后续修复计划。

- [ ] **Step 5: 提交**

提交信息：`RBAC 全量验收报告`

---

## 验收记录模板

| 编号 | 验收项 | 结果 | 证据 / 备注 |
|---|---|---|---|
| BE-01 | 匿名访问 70 个需权限接口 | 待填 | |
| BE-02 | 匿名访问 me 接口 | 待填 | |
| BE-03 | 公开白名单 | 待填 | |
| BE-04 | 无角色用户 | 待填 | |
| BE-05 | viewer 只读 | 待填 | |
| BE-06 | viewer 写拒绝 | 待填 | |
| BE-07 | operator 业务 | 待填 | |
| BE-08 | operator 系统管理拒绝 | 待填 | |
| BE-09 | admin 角色非超管 | 待填 | |
| BE-10 | 超管绕过 | 待填 | |
| BE-11 | 登录字段 | 待填 | |
| BE-12 | `/auth/me` | 待填 | |
| BE-13 | 权限变更即时 | 待填 | |
| BE-14 | 禁用用户 | 待填 | |
| BE-15 | 403 刷新身份 | 待填 | |
| BE-16 | 创建无角色 | 待填 | |
| BE-17 | 空角色列表 | 待填 | |
| BE-18 | 删除系统角色 | 待填 | |
| BE-19 | 删除被引用角色 | 待填 | |
| BE-20 | 孤儿权限清理 | 待填 | |
| BE-21 | 自锁保护 | 待填 | |
| BE-22 | 非超管授予 admin | 待填 | |
| BE-23 | 非超管授予超集 | 待填 | |
| BE-24 | 70/70 覆盖率 | 待填 | |
| BE-25 | 审计日志 | 待填 | |
| BE-26 | admin 业务回归 | 待填 | |
| BE-27 | 用户原子创建 | 待填 | |
| BE-28 | 列表/详情契约 | 待填 | |
| BE-29 | 读依赖 | 待填 | |
| BE-30 | 权限接口移除 | 待填 | |
| FE-01 至 FE-15 | 前端验收 | 待填 | |

## 验收清单

- [ ] fixture 四类账号可用；
- [ ] 矩阵恰好 70 项；
- [ ] 匿名 401、无权限 403、有权限 200/404；
- [ ] 无 500；
- [ ] 登录身份/`auth/me` 契约；
- [ ] 治理规则全部通过；
- [ ] 迁移结果符合 52+8；
- [ ] 前端手工验收通过；
- [ ] 全量 pytest、build、lint 通过；
- [ ] 验收报告填写完成。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 矩阵漏接口 | 覆盖率测试 + 模块数量断言 |
| 测试串库 | 临时 SQLite + 依赖覆盖 |
| MinIO/外部 API 不可用 | mock 或标记跳过并记录 |
| 前端无自动化 | 手工清单 + 构建/Lint |
| 403/404 顺序 | 矩阵包含存在/不存在两种资源 id |
