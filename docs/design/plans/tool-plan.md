# 工具模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为工具 CRUD、测试、启用/禁用接口接入 RBAC 权限，并验证 operator 全量、viewer 只读。  
> **架构**：不改变 Tool 的 JSON 配置与 Function Calling 逻辑；在 `api.py` 增加 `require_permission`；启用/禁用共用 `tool:enable`。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.4、6.5.3。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 权限码：`tool:read/create/update/delete/test/enable`。
- operator 拥有全部工具权限；viewer 仅 `tool:read`。
- `tool:enable` 同时覆盖启用与禁用，不拆分。
- 不改变工具调用测试的现有配置格式与响应。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问任意工具接口 | 401 |
| viewer 读列表/详情 | 200 |
| viewer 注册/编辑/删除/测试/启停 | 403 |
| operator 全部 | 200 |
| 有 `tool:update` 无 `tool:test` | 测试 403 |
| 有 `tool:test` 无 `tool:enable` | 启停 403 |
| 启用与禁用使用同一权限 | 只有 `tool:enable` 才能两者都做 |
| 无权限且工具不存在 | 403，不泄露存在性 |

## 现状与范围

| 方法 | 路径 | 目标权限 |
|---|---|---|
| GET | `/tools` | `tool:read` |
| GET | `/tools/{id}` | `tool:read` |
| POST | `/tools` | `tool:create` |
| PUT | `/tools/{id}` | `tool:update` |
| DELETE | `/tools/{id}` | `tool:delete` |
| POST | `/tools/{id}/test` | `tool:test` |
| POST | `/tools/{id}/enable` | `tool:enable` |
| POST | `/tools/{id}/disable` | `tool:enable` |

**不在本计划**：工具前端页面、工具调用沙箱/执行器改造。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/tool/api.py` | 8 个接口权限依赖 |
| 测试 | `test/test_tool_rbac.py` | 权限矩阵、启停 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | Tool 路由 | 无 | 每个接口增加对应 `require_permission` |
| 产出 | `test_tool_rbac.py` | 无 | 8 接口 × 四类账号 |

---

## Task 1: 读接口接入 `tool:read`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/tool/api.py` | list/detail |
| 测试 | `test/test_tool_rbac.py` | 读权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_tool_read_matrix`，断言：

1. 匿名 list/detail → 401；
2. viewer/operator/admin → 200；
3. 无角色 → 403；
4. 有权限但 id 不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_tool_rbac.py -k "read" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

list/detail 增加 `tool:read`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_tool_rbac.py -k "read" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`工具读接口接入权限`

---

## Task 2: CRUD 写接口接入

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/tool/api.py` | create/update/delete |
| 测试 | `test/test_tool_rbac.py` | 写权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_tool_crud_matrix`，断言：

1. 匿名 → 401；
2. viewer → 403；
3. operator/admin → 200；
4. 删除不存在：有权限 404，无权限 403；
5. 创建工具时 `created_by` 写入当前用户。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_tool_rbac.py -k "crud" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `tool:create/update/delete`；创建接口传当前用户。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_tool_rbac.py -k "crud" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`工具 CRUD 接入权限`

---

## Task 3: 测试接口接入 `tool:test`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/tool/api.py` | test |
| 测试 | `test/test_tool_rbac.py` | 测试权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_tool_test_permission`，断言：

1. 匿名 → 401；
2. viewer → 403；
3. operator/admin → 200（或按现有业务结果）；
4. 只有 `tool:update` 无 `tool:test` 的自定义角色 → 403；
5. 资源不存在：有权限 404，无权限 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_tool_rbac.py -k "test_permission" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

test 接口增加 `tool:test`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_tool_rbac.py -k "test_permission" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`工具测试接口接入权限`

---

## Task 4: 启用/禁用接入 `tool:enable`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/tool/api.py` | enable/disable |
| 测试 | `test/test_tool_rbac.py` | 启停权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_tool_enable_disable_permission`，断言：

1. 匿名 → 401；
2. viewer → 403；
3. operator/admin → 200；
4. 只有 `tool:test` 无 `tool:enable` 的角色 → 403；
5. 启用与禁用都要求 `tool:enable`；
6. 状态变更结果与现有业务一致。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_tool_rbac.py -k "enable" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

enable/disable 都增加 `tool:enable`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_tool_rbac.py -k "enable" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`工具启用禁用接入权限`

---

## Task 5: 全矩阵与回归

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_tool_rbac.py` | 全矩阵 |

**步骤**

- [ ] **Step 1: 写参数化矩阵测试**

覆盖 8 个接口 × admin/operator/viewer/no-role/anonymous。

- [ ] **Step 2: 运行确认失败**

运行：`pytest test/test_tool_rbac.py -k "matrix" -v`

- [ ] **Step 3: 修正遗漏**

只修正依赖。

- [ ] **Step 4: 运行模块测试**

运行：`pytest test/test_tool_rbac.py -v`  
预期：全部 PASS；现有工具测试不回归。

- [ ] **Step 5: 提交**

提交信息：`工具权限矩阵测试`

---

## 验收清单

- [ ] 8 个接口全部接入权限码；
- [ ] viewer 只读；
- [ ] operator 全通；
- [ ] test 与 enable 独立；
- [ ] 启用/禁用共用 `tool:enable`；
- [ ] `created_by` 正确；
- [ ] 401/403/404 顺序正确；
- [ ] 现有工具测试不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 启停拆成两个权限 | V3 明确 `tool:enable` 共用 |
| viewer 被误授予写权限 | 矩阵只给 `tool:read` |
| 工具测试依赖外部 API | 使用 mock；测试失败标注环境原因 |
