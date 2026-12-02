# 用户模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：让用户创建必须带角色、用户列表返回角色、删除/分配角色具备自锁与越权保护，并给全部用户接口接入权限码。  
> **架构**：`UserService` 负责用户与角色的事务性绑定；治理判断复用 `src/core/rbac.py` 的共享辅助；`UserRepository` 预加载角色避免 N+1；`api.py` 用 `require_permission` 声明权限。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`、`auth-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.5.3、6.5.5、6.5.8、6.4.8。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 创建用户必须至少一个角色；空列表返回 HTTP 200 + code 400。
- 用户与角色绑定必须在同一事务；角色无效时不得留下半成品用户。
- 删除自己、删除最后一个活跃超管一律 403。
- 非超管不能授予 admin 角色，不能授予超出自身权限子集的目标角色。
- 用户列表/搜索必须返回角色，且不得逐用户查询。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 创建用户未带角色 | HTTP 200 + code 400，用户未创建 |
| 创建用户带无效角色 id | HTTP 200 + code 400，用户未创建 |
| 用户名/邮箱重复 | 保持现有业务错误，不创建 |
| 删除自己 | HTTP 403 + code 403 |
| 删除唯一活跃超管 | HTTP 403 + code 403 |
| 非超管授予 admin 角色 | HTTP 403 + code 403 |
| 分配空角色列表 | HTTP 200 + code 400 |
| 移除自己的最后一个角色 | HTTP 403 + code 403 |
| 用户列表 20 条 | 角色使用预加载，SQL 查询次数不随用户数增长 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| `UserCreate` | username/email/password | 增加 role_ids |
| `UserRead` | 无 roles | 增加 roles |
| `UserService.create_user` | 不绑定角色 | 事务性绑定角色 |
| `UserService.assign_roles` | 整体替换，无空/子集校验 | 增加非空、子集、admin 限制 |
| `UserService.delete_user` | 直接删除 | 增加自己/最后超管保护 |
| `UserRepository.search_page` | 普通分页 | 预加载 roles |
| 用户接口 | 无权限依赖 | 接入 7 个接口权限码 |

**不在本计划**：禁用/编辑用户接口（V3 明确本期不新增）；前端用户页（`frontend-rbac-plan.md`）。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/user/schema.py` | `UserCreate.role_ids`、`UserRead.roles`、`RoleBrief` 引用 |
| 修改 | `src/modules/user/service.py` | 创建绑定、删除保护、分配校验 |
| 修改 | `src/modules/user/repository.py` | 预加载角色、超管计数 |
| 修改 | `src/modules/user/api.py` | `require_permission` 依赖 |
| 修改 | `src/core/rbac.py` | 共享治理辅助（若 core 计划未包含） |
| 测试 | `test/test_user_rbac.py` | 创建、列表、删除、分配、接口鉴权 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | `UserCreate` | username、email、password、role_ids | role_ids 必填、至少 1 |
| 修改 | `UserRead` | 无 | 增加 roles: RoleBrief[] |
| 产出 | `ensure_role_assignment_allowed` | actor、目标角色列表 | 非超管子集校验；admin 角色仅超管 |
| 产出 | `ensure_can_delete_user` | actor、target、db | 自己/最后超管保护 |
| 修改 | `UserService.create_user` | UserCreate | 用户 + 角色同事务；返回含 roles 的用户 |
| 修改 | `UserService.assign_roles` | user_id、role_ids | 非空、子集、admin 限制；整体替换 |
| 修改 | `UserService.delete_user` | user_id、actor | 保护后删除 |
| 修改 | 用户接口 | 无 | 7 个接口声明权限码 |

---

## Task 1: `UserCreate.role_ids` 与 `UserRead.roles`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/schema.py` | 请求/响应字段 |
| 测试 | `test/test_user_rbac.py` | 校验与序列化 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_user_create_requires_roles`、`test_user_read_includes_roles`，断言：

1. 缺少 `role_ids` 或空列表被 Pydantic/服务层拒绝（最终为 HTTP 200 + code 400）；
2. `UserRead` 序列化包含 roles，元素含 id/code/name；
3. 用户详情与列表使用同一角色结构；
4. 不把 roles 的完整 permissions 嵌套进用户列表，避免响应膨胀。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "create_requires_roles or read_includes_roles" -v`  
预期：FAIL，字段不存在。

- [ ] **Step 3: 实现 Schema**

- `UserCreate` 增加 `role_ids: list[int]`，必填，最小长度 1；
- `UserRead` 增加 `roles: list[RoleBrief]`；
- 复用 `src/modules/role/schema.py` 的 `RoleBrief`（id/code/name），不要重复定义；
- 保持 `UserWithRolesRead` 兼容，必要时让它继承 `UserRead`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -k "create_requires_roles or read_includes_roles" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`用户创建角色必填与角色返回`

---

## Task 2: 创建用户与角色同事务（含防越权）

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/service.py` | `create_user` |
| 修改 | `src/modules/user/repository.py` | 按 id 批量取角色可复用 RoleRepository |
| 测试 | `test/test_user_rbac.py` | 成功、无效角色、原子性 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_create_user_with_roles`、`test_create_user_with_invalid_role_rolls_back`、`test_create_user_with_duplicate_username_rolls_back`、`test_non_superuser_cannot_create_user_with_admin_or_superset`，断言：

1. 创建成功后用户存在且 roles 与请求一致；
2. 任一 role_id 不存在 → HTTP 200 + code 400，用户不存在；
3. 用户名/邮箱重复 → 现有业务错误，用户不存在；
4. 不产生孤立的 user_roles 记录；
5. 非超管创建用户时授予 admin 角色 → 403，用户未创建；
6. 非超管创建用户时授予权限超集角色 → 403，用户未创建。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "create_user" -v`  
预期：FAIL，创建不绑定角色。

- [ ] **Step 3: 实现创建**

- 先校验用户名/邮箱唯一；
- 通过 RoleRepository 按 id 批量查角色，数量不匹配即抛业务异常；
- 调用 `ensure_role_assignment_allowed` 做子集/admin 校验；失败时用户未创建；
- 创建用户并 flush 获得 id；
- 设置 `user.roles = roles`；
- 依赖 `get_db` 的自动 commit；异常时 rollback；
- 返回含 roles 的用户对象。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -k "create_user" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`用户创建与角色绑定同事务`

---

## Task 3: 用户列表/搜索预加载角色

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/repository.py` | 预加载 roles |
| 修改 | `src/modules/user/service.py` | 返回含 roles 的 Schema |
| 测试 | `test/test_user_rbac.py` | 角色展示与查询次数 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_user_search_returns_roles`、`test_user_list_does_not_n_plus_one`，断言：

1. `/users/search` 每项包含 roles；
2. `/users` 每项包含 roles；
3. 查询 20 个用户时，SQL 次数固定（可用 SQLAlchemy 事件计数），不随用户数增长；
4. 无角色用户返回空 roles。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "search_returns_roles or n_plus_one" -v`  
预期：FAIL，UserRead 无 roles 或出现 N+1。

- [ ] **Step 3: 实现预加载**

- 在 `UserRepository` 的分页/列表查询中使用 `selectinload(User.roles)`；
- `UserService.search_page`/`list_users` 返回 ORM 对象后由 API 转 `UserRead`；
- 不在循环里访问 `user.roles` 触发懒加载。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -k "search_returns_roles or n_plus_one" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`用户列表返回角色并预加载`

---

## Task 4: 删除用户保护

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/service.py` | `delete_user` |
| 修改 | `src/modules/user/api.py` | 传入当前用户 |
| 修改 | `src/core/rbac.py` | `ensure_can_delete_user` |
| 测试 | `test/test_user_rbac.py` | 自己、最后超管、普通用户 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_cannot_delete_self`、`test_cannot_delete_last_active_superuser`、`test_can_delete_other_user`，断言：

1. 删除自己 → HTTP 403 + code 403；
2. 删除唯一活跃超管 → 403；
3. 系统有两个活跃超管时，删除其中一个 → 允许；
4. 删除普通用户 → 成功，user_roles 关联级联删除；
5. 用户不存在 → 业务 404，不误报 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "delete" -v`  
预期：FAIL，当前直接删除。

- [ ] **Step 3: 实现保护**

- API 将当前用户传入 Service；
- Service 先查目标用户；不存在抛 404 业务异常；
- 目标 id 等于当前用户 id → 403；
- 目标 `is_superuser=true` 且为最后一个活跃超管 → 403；
- 通过后删除；
- 提供一个可复用的超管计数方法，避免重复查询。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -k "delete" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`用户删除自锁保护`

---

## Task 5: 分配角色校验

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/service.py` | `assign_roles` |
| 修改 | `src/core/rbac.py` | 子集/admin 校验 |
| 测试 | `test/test_user_rbac.py` | 空列表、子集、admin、最后一个角色 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_assign_roles_rejects_empty`、`test_non_superuser_cannot_grant_admin_role`、`test_non_superuser_cannot_grant_superset`、`test_cannot_remove_own_last_role`、`test_cannot_remove_own_last_superuser_role`，断言：

1. 空列表 → HTTP 200 + code 400；
2. 非超管分配 admin 角色 → 403；
3. 非超管分配的目标角色权限集合不是自身子集 → 403；
4. 用户移除自己的最后一个角色 → 403；
5. 超管可以分配 admin 角色；
6. 角色 id 不存在 → 400，原角色关系不变；
7. 最后活跃超管移除自己的 admin 角色 → 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "assign_roles" -v`  
预期：FAIL。

- [ ] **Step 3: 实现校验**

- 校验 role_ids 非空；
- 批量查角色，数量不匹配 → 400；
- 若操作人非超管：
  - 目标角色包含 admin → 403；
  - 目标角色权限集合必须是操作人有效权限的子集，否则 403；
- 若目标是操作人自己且新角色为空/会移除最后一个角色 → 403；
- 若操作人是最后活跃超管，且新角色不包含 admin 角色 → 403；
- 通过后整体替换 `user.roles`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -k "assign_roles" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`用户角色分配防越权与自锁`

---

## Task 6: 用户接口接入权限码

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/api.py` | `require_permission` |
| 测试 | `test/test_user_rbac.py` | 401/403/200 矩阵 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加参数化测试 `test_user_endpoints_permission_matrix`，覆盖：

1. `GET /users`、`GET /users/search`、`GET /users/{id}`、`GET /users/{id}/roles` → `user:read`；
2. `POST /users` → `user:create`；
3. `DELETE /users/{id}` → `user:delete`；
4. `PUT /users/{id}/roles` → `user:assign_role`；
5. `GET /users/me` → 仅登录；
6. 匿名全部 401；viewer/operator 403；admin 200；无角色用户除 me 外 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "permission_matrix" -v`  
预期：FAIL，接口无权限依赖。

- [ ] **Step 3: 接入依赖**

在 `api.py` 的每个路由参数中增加 `Depends(require_permission("..."))`；`/users/me` 只保留 `get_current_user`；删除操作的 Service 调用传入当前用户。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`用户接口接入 RBAC 权限`

---

## Task 7: 用户变更审计

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/user/service.py` | 创建/删除/分配角色审计 |
| 测试 | `test/test_user_rbac.py` | 审计字段与脱敏 |

**接口**

- 消费：`audit_event`。
- 产出：`user_create`、`user_delete`、`user_assign_roles` 三类事件，含操作人、目标用户、角色变更前后。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_user_create_is_audited`、`test_user_delete_is_audited`、`test_user_assign_roles_is_audited`，断言：

1. 创建用户产生事件，含目标用户名与角色 id；
2. 删除用户产生事件，含目标用户 id/用户名；
3. 分配角色产生事件，含变更前后角色 code；
4. 日志不含密码哈希、token；
5. 审计失败不影响主流程（记录 warning，不阻断）。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_user_rbac.py -k "audited" -v`  
预期：FAIL。

- [ ] **Step 3: 实现审计**

在 Service 的成功分支调用 `audit_event`；角色对比使用 code 列表；操作人从 API 传入的当前用户获取；不记录密码字段。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_user_rbac.py -k "audited" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`用户变更审计`

---

## 验收清单

- [ ] 创建用户必须带角色，空/无效角色不留下用户；
- [ ] 用户名/邮箱重复仍按现有错误处理；
- [ ] 列表/搜索返回角色，无 N+1；
- [ ] 删除自己/最后超管 403；
- [ ] 分配空角色 400；
- [ ] 非超管不能授予 admin/超集（分配角色与创建用户两条路径都覆盖）；
- [ ] 用户接口 7 个权限码全部接入；
- [ ] 创建/删除/分配角色均有审计日志，且不含密码/token；
- [ ] 匿名 401、无权限 403、admin 200；
- [ ] 现有用户 CRUD 测试不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 预加载影响分页性能 | `selectinload` 一次批量加载；用查询计数测试 |
| 创建事务部分成功 | 先查角色再创建；异常回滚；测试无残留 |
| 超管子集判断复杂 | 复用 `get_user_permission_codes`；超管直接放行 |
| 最后一个角色判断误伤 | 仅当目标是操作人自己且新角色为空时拒绝 |
