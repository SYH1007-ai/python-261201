# 角色模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：让系统角色不可删除/不可改 code、admin 权限不可裁剪、权限分配具备子集与读依赖校验，并给角色接口接入权限码。  
> **架构**：`RoleService` 负责角色生命周期与权限替换；系统角色与超管判断复用 `src/core/rbac.py`；`RoleRepository` 提供角色按 code/ids 查询与用户计数；`api.py` 用 `require_permission` 声明权限。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.6-6.4.9、6.5.3、6.5.8。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- admin/operator/viewer 为系统角色：不可删除、code 不可改；admin 权限不可裁剪。
- 非超管不能修改系统角色。
- 角色 code 创建后不可修改；请求中出现 code 必须返回 400，不能静默忽略。
- 删除被用户引用的自定义角色返回 HTTP 200 + code 409。
- 权限分配必须是操作人自身权限子集，且满足 6.4.9 读依赖。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 删除 admin/operator/viewer | HTTP 403 + code 403 |
| 删除被 3 个用户引用的自定义角色 | HTTP 200 + code 409，角色保留 |
| 修改 admin 角色权限 | HTTP 403 + code 403 |
| 非超管修改 operator/viewer | HTTP 403 + code 403 |
| 请求体携带 role.code | HTTP 200 + code 400，不能静默忽略 |
| 非超管分配自己没有的权限 | HTTP 403 + code 403 |
| 分配 `agent:create` 但未分配 `agent:read` | HTTP 200 + code 400 |
| 自定义角色权限传空列表 | 允许（角色无权限），但用户无法访问业务 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| `roles.is_system` | 无 | 由 migration 增加；本计划读取并保护 |
| `RoleRead` | 无 is_system | 增加字段 |
| `RoleCreate` | code/name/description | 服务端设置 is_system=false |
| `RoleUpdate` | name/description | 显式拒绝 code |
| `delete_role` | 直接删除 | 系统角色 403；有用户 409 |
| `assign_permissions` | 直接替换 | admin 锁定、系统角色超管限制、子集、读依赖 |
| 角色接口 | 无权限依赖 | 接入 7 个接口权限码 |

**不在本计划**：用户角色分配（`user-plan.md`）、前端角色页（`frontend-rbac-plan.md`）。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/role/schema.py` | `RoleRead.is_system`、Update 拒绝 code |
| 修改 | `src/modules/role/service.py` | 创建/更新/删除/分配权限保护 |
| 修改 | `src/modules/role/repository.py` | 用户计数、按 code 查询 |
| 修改 | `src/modules/role/api.py` | `require_permission` 依赖 |
| 修改 | `src/core/rbac.py` | 子集、读依赖、系统角色判断辅助 |
| 测试 | `test/test_role_rbac.py` | 创建、更新、删除、权限分配、接口鉴权 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 产出 | `RoleBrief` | 无 | `id`、`code`、`name`；供 user/auth 模块复用，避免重复定义 |
| 修改 | `RoleRead` | 无 | 增加 `is_system: bool` |
| 修改 | `RoleCreate` | code、name、description | 服务端设置 `is_system=false` |
| 修改 | `RoleUpdate` | name、description | 额外字段拒绝；传 code 返回 400 |
| 产出 | `ensure_system_role_mutable` | actor、role | 系统角色仅超管可改；admin 权限不可改 |
| 产出 | `ensure_permission_subset` | actor、permission_codes | 非超管子集校验 |
| 产出 | `ensure_permission_dependencies` | permission_codes | 6.4.9 读依赖校验 |
| 修改 | `RoleService.delete_role` | role_id、actor、db | 系统角色 403；有用户 409 |
| 修改 | `RoleService.assign_permissions` | role_id、ids、actor | 保护 + 子集 + 依赖 |
| 修改 | 角色接口 | 无 | 7 个接口声明权限码 |

---

## Task 1: `RoleBrief`、`RoleRead.is_system` 与自定义角色创建

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/role/schema.py` | 响应字段 |
| 修改 | `src/modules/role/service.py` | 创建时设置 is_system=false |
| 测试 | `test/test_role_rbac.py` | 系统/自定义标识 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_role_read_exposes_is_system`、`test_create_custom_role_is_not_system`，断言：

1. `RoleRead` 返回 `is_system`；
2. `RoleBrief` 包含 id/code/name，且 user/auth 模块复用同一结构；
3. 新建角色 `is_system=false`；
4. 客户端不能在 `RoleCreate` 中指定 `is_system=true`（额外字段拒绝或服务端覆盖）；
5. admin/operator/viewer 返回 `is_system=true`。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_role_rbac.py -k "is_system" -v`  
预期：FAIL，字段不存在。

- [ ] **Step 3: 实现**

- 在 `src/modules/role/schema.py` 定义 `RoleBrief`（id/code/name），供 user/auth 导入；
- `RoleRead` 增加 `is_system`；
- `RoleCreate` 不接受 `is_system`；
- `RoleService.create_role` 固定设置 `is_system=false`；
- 系统角色由 migration 回填。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_role_rbac.py -k "is_system" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`角色系统标识与自定义角色创建`

---

## Task 2: 角色 code 不可修改

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/role/schema.py` | Update 拒绝额外字段 |
| 修改 | `src/modules/role/service.py` | 显式校验 |
| 测试 | `test/test_role_rbac.py` | 传 code 返回 400 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_update_role_with_code_returns_400`，断言：

1. 请求体含 `code` → HTTP 200 + code 400；
2. 仅改 name/description → 成功；
3. 不存在的角色 → 业务 404；
4. 系统角色的 name/description 仅超管可改。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_role_rbac.py -k "update_role_with_code" -v`  
预期：FAIL，Pydantic 静默忽略 code 并返回 200。

- [ ] **Step 3: 实现**

- `RoleUpdate` 配置额外字段拒绝，或服务层检查请求原始字段；
- 服务层对系统角色校验操作人是否超管；
- 保持 code 不可变。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_role_rbac.py -k "update_role_with_code" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`角色编码不可变校验`

---

## Task 3: 删除角色保护

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/role/service.py` | `delete_role` |
| 修改 | `src/modules/role/repository.py` | 统计角色用户数 |
| 测试 | `test/test_role_rbac.py` | 系统角色、有用户、无用户 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_cannot_delete_system_role`、`test_cannot_delete_role_with_users`、`test_can_delete_unused_custom_role`，断言：

1. 删除系统角色 → HTTP 403 + code 403；
2. 删除被用户引用的自定义角色 → HTTP 200 + code 409，角色保留；
3. 删除无用户引用的自定义角色 → 成功，role_permissions 级联删除；
4. 不存在角色 → 业务 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_role_rbac.py -k "delete" -v`  
预期：FAIL，当前直接删除。

- [ ] **Step 3: 实现**

- 查角色；不存在 404；
- `is_system=true` → 403；
- 统计 `user_roles` 中引用数；大于 0 → 409；
- 通过后删除。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_role_rbac.py -k "delete" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`角色删除系统与引用保护`

---

## Task 4: 分配权限保护

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/role/service.py` | `assign_permissions` |
| 修改 | `src/core/rbac.py` | 子集/读依赖辅助 |
| 测试 | `test/test_role_rbac.py` | admin、系统角色、子集、依赖 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_admin_role_permissions_locked`、`test_non_superuser_cannot_edit_system_role`、`test_non_superuser_cannot_grant_superset`、`test_write_permission_requires_read_dependency`、`test_empty_permissions_allowed_for_custom_role`，断言：

1. 修改 admin 角色权限 → HTTP 403 + code 403；
2. 非超管修改 operator/viewer → 403；
3. 非超管分配超出自身有效权限的权限 → 403；
4. 分配 `agent:create` 但未分配 `agent:read` → HTTP 200 + code 400；
5. 自定义角色分配空列表 → 允许；
6. 权限 id 不存在 → 400，原权限不变。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_role_rbac.py -k "assign_permissions or dependency" -v`  
预期：FAIL。

- [ ] **Step 3: 实现**

- 查角色；不存在 404；
- admin 角色 → 403；
- 操作人非超管且角色是系统角色 → 403；
- 批量查权限，数量不匹配 → 400；
- 操作人非超管时，目标权限码集合必须是自身有效权限子集，否则 403；
- 校验 6.4.9 读依赖：若包含写权限，必须包含对应 read 权限；缺失返回 400；
- 通过后整体替换 `role.permissions`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_role_rbac.py -k "assign_permissions or dependency" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`角色权限分配防越权与依赖校验`

---

## Task 5: 角色接口接入权限码

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/role/api.py` | `require_permission` |
| 测试 | `test/test_role_rbac.py` | 401/403/200 矩阵 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加参数化测试 `test_role_endpoints_permission_matrix`，覆盖：

1. `GET /roles/`、`GET /roles/search`、`GET /roles/{id}` → `role:read`；
2. `POST /roles` → `role:create`；
3. `PUT /roles/{id}` → `role:update`；
4. `DELETE /roles/{id}` → `role:delete`；
5. `PUT /roles/{id}/permissions` → `role:assign_permission`；
6. 匿名 401；viewer/operator 403；admin 200。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_role_rbac.py -k "permission_matrix" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

在每个路由参数中增加对应 `require_permission`；删除/修改/分配权限的 Service 调用传入当前用户，供治理判断。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_role_rbac.py -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`角色接口接入 RBAC 权限`

---

## Task 6: 角色变更审计

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/role/service.py` | 创建/更新/删除/分配权限审计 |
| 测试 | `test/test_role_rbac.py` | 审计字段与脱敏 |

**接口**

- 消费：`audit_event`。
- 产出：`role_create`、`role_update`、`role_delete`、`role_assign_permissions` 四类事件。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_role_mutations_are_audited`，断言：

1. 创建角色记录 code/name；
2. 更新记录变更前后 name/description；
3. 删除记录角色 code/name；
4. 分配权限记录变更前后的权限码集合；
5. 管理员角色权限分配被拒绝时也记录尝试（可复用权限拒绝日志）；
6. 日志不含 token/密码。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_role_rbac.py -k "audited" -v`  
预期：FAIL。

- [ ] **Step 3: 实现审计**

在 Service 的成功分支与关键拒绝分支调用 `audit_event`；权限集合使用 code 列表，不使用 id；操作人从 API 传入。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_role_rbac.py -k "audited" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`角色变更审计`

---

## 验收清单

- [ ] `RoleRead.is_system` 正确；
- [ ] 自定义角色创建为 `is_system=false`；
- [ ] 传 code 更新返回 400；
- [ ] 删除系统角色 403；
- [ ] 删除被引用角色 409；
- [ ] admin 权限不可改；
- [ ] 非超管不能改系统角色/授予超集；
- [ ] 写权限缺 read 依赖返回 400；
- [ ] 角色接口 7 个权限码接入；
- [ ] 创建/更新/删除/分配权限均有审计日志，且不含敏感信息；
- [ ] 现有角色 CRUD 测试不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| Pydantic 静默忽略 code | Update 配置额外字段拒绝；测试覆盖 |
| 系统角色被误删 | `is_system` 校验 + 测试 |
| 子集判断依赖预加载 | 复用 `get_user_permission_codes` |
| 读依赖误伤内置角色 | 内置角色已满足；只校验自定义角色分配 |
| 角色删除后用户变无角色 | 有用户引用时 409，要求先解除 |
