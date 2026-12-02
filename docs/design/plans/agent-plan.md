# Agent 模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为 Agent 的 CRUD、版本、启停、发布、回滚接口接入 RBAC 权限，并验证 operator 全量、viewer 只读。  
> **架构**：不改变 Agent 的 JSON 配置与版本快照逻辑；在 `api.py` 增加 `require_permission`；启停、发布、回滚分别使用独立权限码。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.4、6.5.3。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 权限码：`agent:read/create/update/delete/start/stop/publish/rollback`。
- operator 拥有全部 Agent 权限；viewer 仅 `agent:read`。
- `agent:test` 为预留权限，本期不接入后端；Agent 测试页按 `agent:read` 放行。
- 启动/停止、发布/回滚必须分别校验，不得互相替代。
- 不改变版本快照、当前版本、发布者、运行状态等业务逻辑。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问任意 Agent 接口 | 401 |
| viewer 读列表/详情/版本 | 200 |
| viewer 创建/编辑/删除/启动/停止/发布/回滚 | 403 |
| operator 全部 Agent 操作 | 200 |
| 有 `agent:update` 无 `agent:start` | 启动 403 |
| 有 `agent:start` 无 `agent:stop` | 停止 403 |
| 有 `agent:publish` 无 `agent:rollback` | 回滚 403 |
| 无权限且 Agent 不存在 | 403，不泄露存在性 |
| 发布/回滚后当前版本标记 | 保持现有业务行为 |
| 创建时 `created_by` | 写入当前用户 |

## 现状与范围

| 方法 | 路径 | 目标权限 |
|---|---|---|
| GET | `/agents` | `agent:read` |
| GET | `/agents/{id}` | `agent:read` |
| GET | `/agents/{id}/versions` | `agent:read` |
| POST | `/agents` | `agent:create` |
| PUT | `/agents/{id}` | `agent:update` |
| DELETE | `/agents/{id}` | `agent:delete` |
| POST | `/agents/{id}/start` | `agent:start` |
| POST | `/agents/{id}/stop` | `agent:stop` |
| POST | `/agents/{id}/publish` | `agent:publish` |
| POST | `/agents/{id}/rollback` | `agent:rollback` |

**不在本计划**：Agent 前端页面、Agent 测试执行接口（预留 `agent:test`）、Agent 监控数据接口。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/agent/api.py` | 10 个接口权限依赖 |
| 测试 | `test/test_agent_rbac.py` | 权限矩阵、生命周期、版本 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | Agent 路由 | 无 | 每个接口增加对应 `require_permission` |
| 产出 | `test_agent_rbac.py` | 无 | 10 接口 × 四类账号 |

---

## Task 1: 读接口接入 `agent:read`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/agent/api.py` | list/detail/versions |
| 测试 | `test/test_agent_rbac.py` | 读权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_agent_read_matrix`，断言：

1. 匿名 3 个读接口 → 401；
2. viewer/operator/admin → 200；
3. 无角色 → 403；
4. 有权限但 Agent 不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_agent_rbac.py -k "read" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

list/detail/versions 增加 `agent:read`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_agent_rbac.py -k "read" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Agent 读接口接入权限`

---

## Task 2: CRUD 写接口接入

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/agent/api.py` | create/update/delete |
| 测试 | `test/test_agent_rbac.py` | 写权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_agent_crud_matrix`，断言：

1. 匿名 → 401；
2. viewer → 403；
3. operator/admin → 200；
4. 删除不存在：有权限 404，无权限 403；
5. 创建时 `created_by` 为当前用户；
6. 更新不改变版本快照逻辑。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_agent_rbac.py -k "crud" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `agent:create/update/delete`；创建接口传当前用户。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_agent_rbac.py -k "crud" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Agent CRUD 接入权限`

---

## Task 3: 启动/停止独立权限

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/agent/api.py` | start/stop |
| 测试 | `test/test_agent_rbac.py` | 启停权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_agent_start_requires_start_permission`、`test_agent_stop_requires_stop_permission`，断言：

1. 有 `agent:update` 无 `agent:start` → 启动 403；
2. 有 `agent:start` 无 `agent:stop` → 停止 403；
3. viewer → 启动/停止 403；
4. operator/admin → 200；
5. 资源不存在：有权限 404，无权限 403；
6. 状态变化与现有业务一致。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_agent_rbac.py -k "start or stop" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

start 增加 `agent:start`，stop 增加 `agent:stop`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_agent_rbac.py -k "start or stop" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Agent 启停独立权限`

---

## Task 4: 发布/回滚独立权限

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/agent/api.py` | publish/rollback |
| 测试 | `test/test_agent_rbac.py` | 版本权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_agent_publish_requires_publish_permission`、`test_agent_rollback_requires_rollback_permission`，断言：

1. 有 `agent:update` 无 `agent:publish` → 发布 403；
2. 有 `agent:publish` 无 `agent:rollback` → 回滚 403；
3. viewer → 发布/回滚 403；
4. operator/admin → 200；
5. 发布后版本快照/当前标记与现有业务一致；
6. 回滚不存在的版本 → 现有业务错误，不误报权限错误。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_agent_rbac.py -k "publish or rollback" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

publish 增加 `agent:publish`，rollback 增加 `agent:rollback`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_agent_rbac.py -k "publish or rollback" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Agent 发布回滚独立权限`

---

## Task 5: 全矩阵与回归

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_agent_rbac.py` | 全矩阵 |

**步骤**

- [ ] **Step 1: 写参数化矩阵测试**

覆盖 10 个接口 × admin/operator/viewer/no-role/anonymous。

- [ ] **Step 2: 运行确认失败**

运行：`pytest test/test_agent_rbac.py -k "matrix" -v`

- [ ] **Step 3: 修正遗漏**

只修正依赖。

- [ ] **Step 4: 运行模块测试**

运行：`pytest test/test_agent_rbac.py -v`  
预期：全部 PASS；现有 Agent CRUD/版本/发布测试不回归。

- [ ] **Step 5: 提交**

提交信息：`Agent 权限矩阵测试`

---

## 验收清单

- [ ] 10 个接口全部接入权限码；
- [ ] viewer 只读；
- [ ] operator 全通；
- [ ] start/stop 独立；
- [ ] publish/rollback 独立；
- [ ] `agent:test` 未误接入后端；
- [ ] `created_by` 正确；
- [ ] 版本/发布/回滚业务不回归；
- [ ] 401/403/404 顺序正确。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 启停被 update 覆盖 | 独立权限码与测试 |
| 发布/回滚被混用 | 独立权限码与测试 |
| 版本逻辑被改 | 只加依赖，不改 Service |
| operator 被误限 | V3 矩阵明确 operator 全部 Agent 权限 |
