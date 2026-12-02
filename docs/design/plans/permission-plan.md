# 权限模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：把权限管理改成只读目录 + 元信息编辑，移除新增/删除接口，并给权限查询/修改接口接入权限码。  
> **架构**：权限目录由 `permission/catalog.py` 与数据库同步；`PermissionRead` 暴露 module/is_system；`api.py` 只保留列表、搜索、详情、更新四类接口。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.4-6.4.5、6.5.3、6.5.5。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 权限目录固定 52 生效 + 8 预留；不提供新增/删除权限的 API。
- 权限 code 创建后不可修改；请求中出现 code 返回 HTTP 200 + code 400。
- 权限元信息仅允许修改名称、描述。
- 系统权限不可删除；本计划直接移除删除接口。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| `GET /permissions/` | 返回 60 个目录权限（迁移后） |
| `POST /permissions` | 404/405，接口不存在 |
| `DELETE /permissions/{id}` | 404/405，接口不存在 |
| 更新请求携带 code | HTTP 200 + code 400 |
| viewer/operator 访问权限接口 | 403 |
| admin 访问 | 200 |
| 返回分组 | 每条含 module/is_system，前端可按 module 分组 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| `PermissionRead` | code/name/description | 增加 module/is_system |
| `POST /permissions` | 存在 | 移除 |
| `DELETE /permissions/{id}` | 存在 | 移除 |
| `PermissionUpdate` | name/description | 显式拒绝 code |
| `PermissionService.create/delete` | 存在 | 移除或标记不可用 |
| 权限接口 | 无权限依赖 | 4 个接口接入权限码 |

**不在本计划**：目录数据同步（`migration-plan.md`）、前端权限页（`frontend-rbac-plan.md`）。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/permission/schema.py` | Read 字段、Update 拒绝 code |
| 修改 | `src/modules/permission/service.py` | 移除 create/delete，保留查询/更新 |
| 修改 | `src/modules/permission/api.py` | 移除 POST/DELETE，接入权限依赖 |
| 测试 | `test/test_permission_rbac.py` | 字段、接口移除、更新、鉴权 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | `PermissionRead` | 无 | code、name、description、module、is_system |
| 修改 | `PermissionUpdate` | name、description | 拒绝 code；仅更新两项 |
| 修改 | `PermissionService` | 无 | 只保留 get/list/update/search |
| 修改 | 权限接口 | 无 | GET 列表/搜索/详情 + PUT 更新；POST/DELETE 移除 |

---

## Task 1: 权限返回字段

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/schema.py` | Read 字段 |
| 测试 | `test/test_permission_rbac.py` | 序列化与分组 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_permission_read_exposes_module_and_is_system`、`test_permission_list_groupable_by_module`，断言：

1. `PermissionRead` 含 `module`、`is_system`；
2. 列表返回按 module 可分组的字段；
3. 本期所有权限 `is_system=true`；
4. 字段缺失时测试失败。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_permission_rbac.py -k "read_exposes or groupable" -v`  
预期：FAIL。

- [ ] **Step 3: 实现**

- `PermissionRead` 增加 `module`、`is_system`；
- 确保 ORM 模型字段已由 migration 提供；
- 列表与详情共用同一 Schema。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_permission_rbac.py -k "read_exposes or groupable" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`权限返回模块与系统标识`

---

## Task 2: 移除新增/删除权限接口

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/api.py` | 移除 POST/DELETE |
| 修改 | `src/modules/permission/service.py` | 移除 create/delete |
| 测试 | `test/test_permission_rbac.py` | 404/405 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_permission_create_endpoint_is_gone`、`test_permission_delete_endpoint_is_gone`，断言：

1. `POST /api/v1/permissions` 返回 404 或 405；
2. `DELETE /api/v1/permissions/{id}` 返回 404 或 405；
3. `GET /permissions/` 仍可用；
4. OpenAPI 文档中不再出现这两个接口。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_permission_rbac.py -k "endpoint_is_gone" -v`  
预期：FAIL，接口仍存在。

- [ ] **Step 3: 实现移除**

- 删除路由声明与 Service 方法；
- 保留 `PermissionUpdate` 与 `update_permission`；
- 更新 OpenAPI 快照/文档（若仓库有）。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_permission_rbac.py -k "endpoint_is_gone" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`移除权限新增删除接口`

---

## Task 3: 权限更新拒绝 code

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/schema.py` | Update 拒绝额外字段 |
| 测试 | `test/test_permission_rbac.py` | 传 code 返回 400 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_update_permission_with_code_returns_400`、`test_update_permission_name_description`，断言：

1. 请求体含 `code` → HTTP 200 + code 400；
2. 仅改 name/description → 成功；
3. 不存在的权限 → 业务 404；
4. 返回 module/is_system 不变。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_permission_rbac.py -k "update_permission" -v`  
预期：FAIL，code 被静默忽略。

- [ ] **Step 3: 实现**

- `PermissionUpdate` 配置额外字段拒绝，或服务层显式检查；
- 只更新 name/description；
- 不允许修改 code/module/is_system。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_permission_rbac.py -k "update_permission" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`权限元信息更新与编码不可变`

---

## Task 4: 权限接口接入权限码

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/api.py` | `require_permission` |
| 测试 | `test/test_permission_rbac.py` | 401/403/200 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加参数化测试 `test_permission_endpoints_permission_matrix`，覆盖：

1. `GET /permissions/`、`GET /permissions/search`、`GET /permissions/{id}` → `permission:read`；
2. `PUT /permissions/{id}` → `permission:update`；
3. 匿名 401；viewer/operator 403；admin 200；
4. admin 角色非超管可更新名称/描述；
5. 只读用户不能修改。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_permission_rbac.py -k "permission_matrix" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

在每个路由参数中增加对应 `require_permission`；更新接口传入当前用户（若审计需要）。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_permission_rbac.py -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`权限接口接入 RBAC 权限`

---

## Task 5: 权限元信息变更审计

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/service.py` | 更新审计 |
| 测试 | `test/test_permission_rbac.py` | 审计字段 |

**接口**

- 消费：`audit_event`。
- 产出：`permission_update` 事件，含权限 code、变更前后名称/描述。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_permission_update_is_audited`，断言：

1. 成功更新产生 `permission_update`；
2. 记录权限 code 与变更前后 name/description；
3. 尝试修改 code 被拒绝时也产生拒绝/失败记录；
4. 日志不含 token/密码。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_permission_rbac.py -k "audited" -v`  
预期：FAIL。

- [ ] **Step 3: 实现审计**

在 `update_permission` 成功分支调用 `audit_event`；失败分支记录原因；操作人由 API 传入。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_permission_rbac.py -k "audited" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`权限元信息变更审计`

---

## 验收清单

- [ ] 权限返回 module/is_system；
- [ ] 列表 60 个目录权限；
- [ ] POST/DELETE 接口不存在；
- [ ] 更新 code 返回 400；
- [ ] 更新 name/description 成功；
- [ ] 权限接口 4 个权限码接入；
- [ ] 权限元信息更新有审计日志；
- [ ] 匿名 401、无权限 403、admin 200；
- [ ] 权限页可据此按模块分组。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 移除接口破坏旧前端 | 前端权限页同步移除入口；V3 已声明 |
| 目录数量不一致 | migration 同步 + 目录一致性测试 |
| Pydantic 静默忽略 code | Update 拒绝额外字段；测试覆盖 |
| module 字段为空 | migration 回填；测试断言非空 |
