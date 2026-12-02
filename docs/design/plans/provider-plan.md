# 供应商模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为现有供应商 CRUD 与连接测试接口接入 RBAC 权限，并补齐 401/403/404 行为测试。  
> **架构**：不改变 Provider 的 Service/Repository 结构，只在 `api.py` 的路由参数中增加 `require_permission`；测试覆盖匿名、viewer、operator、admin 四类账号。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.5.3、6.5.8。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 供应商接口仅使用 6.4.4 的 5 个权限码：`provider:read/create/update/delete/test`。
- 匿名 401；已登录无权限 403；有权限但资源不存在 404。
- 不改变现有请求/响应结构；不新增供应商功能。
- 前端按钮可见性由 `frontend-rbac-plan.md` 统一处理。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问任意供应商接口 | HTTP 401 + code 401 |
| viewer 访问读接口 | 200 |
| viewer 调用创建/修改/删除/测试 | 403 |
| operator 调用读接口 | 200 |
| operator 调用创建/修改/删除/测试 | 403（operator 对供应商只读） |
| 无权限且资源不存在 | 先返回 403，不泄露资源是否存在 |
| 有权限且资源不存在 | 404 |
| `provider:test` 与 `provider:update` | 分离；只有 update 不能测试连接 |

## 现状与范围

| 方法 | 路径 | 当前状态 | 目标权限 |
|---|---|---|---|
| GET | `/providers` | 无鉴权 | `provider:read` |
| GET | `/providers/{id}` | 无鉴权 | `provider:read` |
| POST | `/providers` | 无鉴权 | `provider:create` |
| PUT | `/providers/{id}` | 无鉴权 | `provider:update` |
| DELETE | `/providers/{id}` | 无鉴权 | `provider:delete` |
| POST | `/providers/{id}/test` | 无鉴权 | `provider:test` |

**不在本计划**：供应商前端页面、模型/模型供应商联动、密钥加密改造。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/provider/api.py` | 6 个接口增加权限依赖 |
| 测试 | `test/test_provider_rbac.py` | 权限矩阵与 404/403 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | Provider 路由 | 无 | 每个接口增加对应 `require_permission` |
| 产出 | `test_provider_rbac.py` | 无 | 6 接口 × 四类账号矩阵 |

---

## Task 1: 读接口接入 `provider:read`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/provider/api.py` | list/detail |
| 测试 | `test/test_provider_rbac.py` | 读权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_provider_read_requires_login`、`test_provider_read_allows_viewer_and_operator`、`test_provider_read_denies_no_role`，断言：

1. 匿名 `GET /providers`、`GET /providers/{id}` → 401；
2. viewer/operator/admin 有 `provider:read` → 200；
3. 无角色用户 → 403；
4. 有权限但 id 不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_provider_rbac.py -k "read" -v`  
预期：FAIL，匿名可访问或权限未接入。

- [ ] **Step 3: 接入依赖**

在 list/detail 路由参数中增加 `Depends(require_permission("provider:read"))`，不修改 Service。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_provider_rbac.py -k "read" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`供应商读接口接入权限`

---

## Task 2: 写接口接入 create/update/delete

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/provider/api.py` | 创建/更新/删除 |
| 测试 | `test/test_provider_rbac.py` | 写权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_provider_write_matrix`，断言：

1. 匿名创建/更新/删除 → 401；
2. viewer/operator 创建/更新/删除 → 403；
3. admin 创建/更新/删除 → 200；
4. 删除不存在 id → 404（admin）；
5. 无权限删除不存在 id → 403，不泄露存在性。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_provider_rbac.py -k "write" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `provider:create`、`provider:update`、`provider:delete` 依赖；不改变业务逻辑。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_provider_rbac.py -k "write" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`供应商写接口接入权限`

---

## Task 3: 连接测试接口接入 `provider:test`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/provider/api.py` | test 接口 |
| 测试 | `test/test_provider_rbac.py` | test 权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_provider_test_permission`，断言：

1. 匿名 → 401；
2. viewer/operator → 403；
3. admin → 200（或按现有业务结果返回）；
4. 只有 `provider:update` 没有 `provider:test` 的自定义角色 → 403；
5. 有 `provider:test` 但资源不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_provider_rbac.py -k "test_permission" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

在 test 路由参数中增加 `provider:test` 依赖。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_provider_rbac.py -k "test_permission" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`供应商测试接口接入权限`

---

## Task 4: 全矩阵与回归

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_provider_rbac.py` | 全矩阵 |

**步骤**

- [ ] **Step 1: 写参数化矩阵测试**

覆盖 6 个接口 × admin/operator/viewer/no-role/anonymous，断言 401/403/200/404 符合 Review Focus。

- [ ] **Step 2: 运行确认失败**

运行：`pytest test/test_provider_rbac.py -k "matrix" -v`  
预期：若前序任务有遗漏则 FAIL。

- [ ] **Step 3: 修正遗漏**

只修正权限依赖，不修改业务逻辑。

- [ ] **Step 4: 运行模块全部测试**

运行：`pytest test/test_provider_rbac.py -v`  
预期：全部 PASS；同时运行现有 Provider 测试确认无回归。

- [ ] **Step 5: 提交**

提交信息：`供应商权限矩阵测试`

---

## 验收清单

- [ ] 6 个接口全部接入权限码；
- [ ] 匿名 401、无权限 403、有权限 404/200；
- [ ] viewer/operator 只读；
- [ ] admin 全通；
- [ ] `provider:test` 与 `provider:update` 分离；
- [ ] 无 403/404 顺序泄露；
- [ ] 现有 Provider CRUD 不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| operator 被误授予写权限 | 按 V3 矩阵只给 `provider:read` |
| 403 先于 404 的实现顺序 | 依赖在路由参数中先执行，业务查询后执行 |
| 现有页面匿名可用 | 前端 RBAC 计划统一处理登录与按钮 |
