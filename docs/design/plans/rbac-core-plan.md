# RBAC 核心实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：建立全平台统一的权限目录、有效权限计算、权限依赖、401/403 异常与审计基础，供所有模块复用。  
> **架构**：权限目录以代码常量为唯一事实来源；`require_permission(code)` 作为 FastAPI 依赖挂到每个受保护接口；`get_current_user` 负责登录与预加载；认证/权限异常分别映射 HTTP 401/403。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、Pydantic v2、pytest、pytest-asyncio。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4、6.5。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 权限目录固定为 **52 个生效 + 8 个预留**；不得临时新增目录外权限码。
- 401/403 必须同时体现在 HTTP 状态码和响应体 `code`。
- 不得在日志或控制台输出 token、密码、验证码明文。
- 本计划不修改任何业务接口的权限声明；业务接入由各模块计划完成。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问受保护路由 | HTTP 401 + code 401，不得 403 或 500 |
| 已登录但无权限 | HTTP 403 + code 403，不得 401 |
| `is_superuser=true` 且没有任何角色 | 通过所有权限校验 |
| 用户 `is_active=false` 但 token 未过期 | HTTP 401，不得放行 |
| 接口声明了目录外权限码 | 测试或启动校验失败，不得静默放行 |
| 用户拥有多个角色 | 有效权限为角色权限并集，不得只取第一个角色 |
| 权限码大小写/格式错误 | 目录一致性测试失败 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| 用户/角色/权限表 | 已有，M:N 关联 | 不新增表；读取权限关系 |
| `get_current_user` | 已有，但只校验 token，打印 token | 改为预加载角色/权限、抛 `AuthException`、移除打印 |
| 权限目录 | `init_data.py` 中为通配码 | 新建代码常量目录，供同步与校验使用 |
| 权限依赖 | 不存在 | 新建 `require_permission` |
| 401/403 | `BizException` 统一 HTTP 200 | 新增专用异常与处理器 |
| 审计 | 仅有请求日志 | 新增 RBAC 审计辅助 |

**不在本计划**：业务接口的权限声明、登录响应扩展、用户/角色/权限治理、数据迁移。以上分别由 `auth-plan.md`、`user-plan.md`、`role-plan.md`、`permission-plan.md`、`migration-plan.md` 完成。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 创建 | `src/modules/permission/catalog.py` | 52+8 权限目录常量、模块映射、目录校验 |
| 创建 | `src/core/rbac.py` | 有效权限并集、超管判断、`require_permission`、`ensure_superuser` |
| 创建 | `src/core/audit.py` | RBAC 结构化审计日志辅助 |
| 修改 | `src/core/exceptions.py` | 新增 `AuthException`、`ForbiddenException` 与处理器 |
| 修改 | `src/core/deps.py` | `get_current_user` 预加载、401、移除 token 打印 |
| 测试 | `test/test_rbac_core.py` | 目录、权限并集、依赖、异常、审计、集成 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 产出 | `ACTIVE_PERMISSIONS` | 无 | 52 个生效权限的元组列表：code、name、module |
| 产出 | `RESERVED_PERMISSIONS` | 无 | 8 个预留权限的元组列表 |
| 产出 | `ALL_PERMISSIONS` | 无 | 上述 60 个权限的合并 |
| 产出 | `PERMISSION_CODES` | 无 | 60 个权限码的集合 |
| 产出 | `MODULE_BY_CODE` | 无 | 权限码到模块名的映射 |
| 产出 | `get_user_permission_codes` | `user: User` | `set[str]`，所有角色权限并集；超管返回全部 60 个 |
| 产出 | `has_permission` | `user: User`, `code: str` | `bool`；超管恒为真 |
| 产出 | `require_permission` | `code: str` | 一个 FastAPI 依赖；无权限抛 `ForbiddenException` |
| 产出 | `ensure_superuser` | `user: User` | 非超管抛 `ForbiddenException` |
| 产出 | `AuthException` | `message: str` | HTTP 401 + code 401 |
| 产出 | `ForbiddenException` | `message: str` | HTTP 403 + code 403 |
| 产出 | `audit_event` | `action`, `operator`, `target_type`, `target_id`, `before`, `after`, `request` | 写结构化日志，自动脱敏 |
| 修改 | `get_current_user` | token、db | 有效用户；失败抛 `AuthException` |

> 说明：`ensure_role_assignment_allowed`、`ensure_can_delete_user`、`ensure_system_role_mutable`、`ensure_permission_subset`、`ensure_permission_dependencies` 由 `user-plan.md` / `role-plan.md` 在同一 `src/core/rbac.py` 中扩展；本计划只保证基础权限判断与依赖。

---

## Task 1: 权限目录常量与一致性校验

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建 | `src/modules/permission/catalog.py` | 52+8 权限常量 |
| 测试 | `test/test_rbac_core.py` | 目录一致性测试 |

**接口**

- 消费：V3 6.4.4、6.4.5 的权限码表。
- 产出：`ACTIVE_PERMISSIONS`、`RESERVED_PERMISSIONS`、`ALL_PERMISSIONS`、`PERMISSION_CODES`、`MODULE_BY_CODE`。

**步骤**

- [ ] **Step 1: 写失败测试**

在 `test/test_rbac_core.py` 添加测试 `test_permission_catalog_is_consistent`，断言：

1. 生效权限数量为 52，预留权限数量为 8，总数为 60；
2. 所有权限码全局唯一；
3. 所有权限码匹配“资源:动作”格式，资源与动作均为小写，动作允许下划线；
4. 每个权限码的模块等于其前缀（如 `user:read` → `user`）；
5. 生效权限包含 V3 列出的 11 个系统管理、9 个模型供应商、6 个 Prompt、12 个知识库、6 个工具、8 个 Agent 权限；
6. 预留权限恰好是 `model:test`、`agent:test`、`conversation:read`、`analytics:read`、`apikey:read`、`audit:read`、`alert:read`、`settings:read`。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py::test_permission_catalog_is_consistent -v`  
预期：FAIL，提示 `catalog` 模块或常量不存在。

- [ ] **Step 3: 实现权限目录**

在 `src/modules/permission/catalog.py` 中定义 52 个生效权限与 8 个预留权限。每个权限包含：权限码、中文名称、模块名。模块名使用权限码前缀。  
同时提供 `PERMISSION_CODES` 集合与 `MODULE_BY_CODE` 映射，并提供目录校验函数 `validate_catalog()`：检查数量、唯一性、格式、模块前缀、生效/预留不重叠。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py::test_permission_catalog_is_consistent -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 权限目录常量与一致性校验`

---

## Task 2: 有效权限并集与超管判断

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建 | `src/core/rbac.py` | 权限计算 |
| 测试 | `test/test_rbac_core.py` | 并集、空角色、超管、禁用 |

**接口**

- 消费：`User.roles`、`Role.permissions`、`PERMISSION_CODES`。
- 产出：`get_user_permission_codes(user) -> set[str]`、`has_permission(user, code) -> bool`。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_effective_permissions_union`、`test_superuser_gets_all_permissions`、`test_user_without_roles_has_no_permissions`、`test_inactive_user_is_not_authorized`，断言：

1. 用户有角色 A（权限 `agent:read`）与角色 B（权限 `prompt:read`）时，有效权限同时包含两者；
2. 无角色用户有效权限为空集合；
3. `is_superuser=true` 且 `is_active=true` 的用户有效权限等于全部 60 个目录码；
4. `is_active=false` 的用户 `has_permission` 为假，或由 `get_current_user` 直接拒绝；
5. 重复权限码在并集后只出现一次。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "effective_permissions or superuser or without_roles or inactive" -v`  
预期：FAIL，函数不存在或行为不符。

- [ ] **Step 3: 实现权限计算**

在 `src/core/rbac.py` 中实现：

- `get_user_permission_codes`：遍历 `user.roles`，收集每个角色的 `permissions` 的 `code`；超管返回 `PERMISSION_CODES` 全量；其他返回集合；
- `has_permission`：先判断 `is_active`，再判断超管，再判断权限码是否在有效集合；
- 对 `user.roles` 或 `role.permissions` 为 `None` 的情况安全处理为空；
- 不在本任务中做数据库查询，只处理已加载对象。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py -k "effective_permissions or superuser or without_roles or inactive" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 有效权限并集与超管绕过`

---

## Task 3: 401/403 异常与全局处理器

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/core/exceptions.py` | 新增异常类与处理器 |
| 测试 | `test/test_rbac_core.py` | 异常到 HTTP 状态映射 |

**接口**

- 消费：现有 `register_exception_handlers(app)`。
- 产出：`AuthException`、`ForbiddenException`；处理器返回 HTTP 401/403 + 统一响应体。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_auth_exception_returns_401`、`test_forbidden_exception_returns_403`，使用 FastAPI `TestClient` 构造一个抛异常的路由，断言：

1. `AuthException` → HTTP 401，body 的 `code` 为 401，`data` 为 null；
2. `ForbiddenException` → HTTP 403，body 的 `code` 为 403，`data` 为 null；
3. 普通 `BizException` 仍为 HTTP 200 + 原业务码，确保不破坏现有契约；
4. 响应结构仍为 `{code, message, data}`。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "auth_exception or forbidden_exception" -v`  
预期：FAIL，异常类或处理器不存在。

- [ ] **Step 3: 实现异常与处理器**

在 `src/core/exceptions.py` 中：

- 新增 `AuthException`，默认 code 401，message 可传入；
- 新增 `ForbiddenException`，默认 code 403；
- 在 `register_exception_handlers` 中注册两个处理器，分别返回 HTTP 401/403 和统一响应体；
- 保留原 `BizException` 处理器为 HTTP 200，避免影响登录表单等业务错误。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py -k "auth_exception or forbidden_exception" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 401/403 异常与处理器`

---

## Task 4: `require_permission` 依赖

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/core/rbac.py` | 新增依赖工厂 |
| 测试 | `test/test_rbac_core.py` | 依赖行为 |

**接口**

- 消费：`get_current_user`、`has_permission`、`ForbiddenException`。
- 产出：`require_permission(code: str)`，返回一个 FastAPI 依赖，成功时返回当前用户，失败时抛 `ForbiddenException`。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_require_permission_allows_authorized`、`test_require_permission_rejects_unauthorized`、`test_require_permission_allows_superuser`，断言：

1. 拥有权限码的用户调用依赖返回该用户；
2. 无权限用户调用依赖抛 `ForbiddenException`；
3. 超管无角色时调用依赖返回该用户；
4. 依赖接收的权限码必须是目录内码；目录外码在测试中抛 `ValueError` 或启动校验失败（二选一，需在实现中固定）。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "require_permission" -v`  
预期：FAIL。

- [ ] **Step 3: 实现依赖**

在 `src/core/rbac.py` 中实现 `require_permission(code)`：

- 校验 `code` 属于 `PERMISSION_CODES`；不在目录中直接抛 `ValueError`，避免拼写错误静默放行；
- 返回一个内部异步依赖函数，参数通过 `Depends(get_current_user)` 获取当前用户；
- 若 `has_permission` 为假，抛 `ForbiddenException`，消息使用中文“无权限执行此操作”；
- 成功返回用户对象。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py -k "require_permission" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 权限依赖 require_permission`

---

## Task 5: `get_current_user` 预加载、401 与 token 脱敏

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/core/deps.py` | 预加载、异常、移除打印 |
| 测试 | `test/test_rbac_core.py` | 登录态与禁用 |
| 测试 | `test/test_rbac_core.py` | 日志不含 token |

**接口**

- 消费：`User`、`Role`、`Permission`、`AuthException`。
- 产出：`get_current_user` 返回带角色/权限的用户；token 无效/过期/不存在/禁用均抛 `AuthException`。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_get_current_user_loads_roles_and_permissions`、`test_get_current_user_rejects_invalid_token`、`test_get_current_user_rejects_inactive_user`、`test_token_is_not_printed_or_logged`，断言：

1. 有效 token 返回用户，且 `user.roles[].permissions` 可直接访问，不再触发额外懒加载；
2. 无效/过期 token 抛 `AuthException`；
3. `is_active=false` 抛 `AuthException`；
4. 调用登录校验的过程中，控制台输出与日志字符串不包含原始 token；
5. 现有 `/users/me` 仍能正常工作（集成测试）。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "get_current_user or token_is_not" -v`  
预期：FAIL，现有实现打印 token、抛 `BizException` 或未预加载。

- [ ] **Step 3: 实现修改**

修改 `src/core/deps.py`：

- 用 `selectinload` 预加载 `User.roles` 与 `Role.permissions`；
- token 解码失败、用户不存在、用户禁用统一抛 `AuthException`；
- 删除 `print` 中的 token 内容；错误日志只记录 user id 或失败原因，不记录 token；
- 保持函数名与依赖注入方式不变，避免业务接口大改。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py -k "get_current_user or token_is_not" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 登录用户预加载与 token 脱敏`

---

## Task 6: RBAC 审计辅助

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建 | `src/core/audit.py` | 结构化审计日志 |
| 测试 | `test/test_rbac_core.py` | 脱敏与字段 |

**接口**

- 消费：Loguru、请求对象（可选）。
- 产出：`audit_event(action, operator, target_type, target_id, before, after, request=None)`。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_audit_event_contains_expected_fields`、`test_audit_event_redacts_secrets`，断言：

1. 日志包含 action、operator id、target type/id、before、after；
2. 传入的 `before`/`after` 若含 `password`、`token`、`captcha` 字段，输出中被替换为“***”；
3. 不抛异常；请求对象为空时也能工作。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "audit_event" -v`  
预期：FAIL。

- [ ] **Step 3: 实现审计辅助**

在 `src/core/audit.py` 中：

- 使用 Loguru 输出单行结构化日志；
- 对字典做浅层脱敏，命中敏感键名时替换值；
- 支持操作人为 User 对象或 id 字符串；
- 记录时间、操作人、动作、目标、变更前后、IP/UA（若请求存在）。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py -k "audit_event" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 审计日志辅助与脱敏`

---

## Task 7: 端到端核心集成测试

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_rbac_core.py` | 最小 FastAPI 应用 |

**接口**

- 消费：`require_permission`、`AuthException`、`ForbiddenException`、`get_current_user`。
- 产出：证明 401/403/200 在真实路由上成立。

**步骤**

- [ ] **Step 1: 写集成测试**

在 `test/test_rbac_core.py` 构建一个只用于测试的 FastAPI 应用，注册一个受保护路由，权限码使用 `agent:read`，断言：

1. 无 token → HTTP 401 + code 401；
2. 有 token 但无 `agent:read` → HTTP 403 + code 403；
3. 有 token 且有 `agent:read` → HTTP 200；
4. 超管无角色 → HTTP 200；
5. 禁用用户 → HTTP 401。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "integration" -v`  
预期：FAIL（若前序任务未完成或接线错误）。

- [ ] **Step 3: 修正接线**

只修正依赖/异常/预加载的接线，不修改业务模块。确保处理器注册顺序正确、依赖返回用户、异常被正确捕获。

- [ ] **Step 4: 运行全部核心测试**

运行：`pytest test/test_rbac_core.py -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 核心端到端集成测试`

---

## Task 8: 越权尝试审计接入

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/core/rbac.py` | `require_permission` 记录拒绝事件 |
| 测试 | `test/test_rbac_core.py` | 拒绝日志字段与脱敏 |

**接口**

- 消费：`audit_event`、`require_permission`、`Request`。
- 产出：无权限时写一条 `permission_denied` 审计日志；有权限时不写拒绝日志。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_permission_denied_is_audited`、`test_allowed_request_does_not_log_denial`，断言：

1. 无权限请求返回 403，同时产生 `permission_denied` 日志；
2. 日志包含操作人 id、请求路径、所需权限码、实际权限码、IP；
3. 日志不包含 token、密码、验证码；
4. 有权限请求不产生拒绝日志；
5. 匿名请求（401）不产生越权日志，避免把未登录误记为越权。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_core.py -k "denied_is_audited or allowed_request" -v`  
预期：FAIL，当前只抛 403，不写日志。

- [ ] **Step 3: 实现**

在 `require_permission` 的依赖中注入 `Request`；当 `has_permission` 为假时：

- 先写 `audit_event("permission_denied", operator=user, target_type="endpoint", target_id=request.url.path, before={"required": code, "actual": sorted(effective_codes)}, request=request)`；
- 再抛 `ForbiddenException`；
- 不记录 Authorization 头与 token。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_core.py -k "denied_is_audited or allowed_request" -v`  
预期：PASS；再跑全部核心测试。

- [ ] **Step 5: 提交**

提交信息：`RBAC 越权尝试审计`

---

## 验收清单

- [ ] 权限目录 52+8，唯一、格式正确、模块前缀正确；
- [ ] 有效权限并集、空角色、超管、禁用行为符合 Review Focus；
- [ ] 401/403 同时体现在 HTTP 状态与响应体 code；
- [ ] 普通 `BizException` 仍为 HTTP 200，不回归；
- [ ] `require_permission` 拒绝目录外权限码；
- [ ] `get_current_user` 预加载角色/权限，移除 token 打印；
- [ ] 审计日志包含必要字段且脱敏；
- [ ] 越权尝试产生 `permission_denied` 日志，有权限请求不产生；
- [ ] 核心集成测试覆盖 401/403/200/超管/禁用；
- [ ] `pytest test/test_rbac_core.py -v` 全绿。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 目录常量与数据库不一致 | `migration-plan.md` 用同一常量同步；一致性测试 |
| 预加载导致查询变多 | `selectinload` 固定两次额外查询；本期不做缓存 |
| 401/403 处理器影响旧接口 | 仅新增异常类型；普通业务异常保持 HTTP 200 |
| 目录外权限码拼写错误 | `require_permission` 直接抛错；测试覆盖 |
| token 仍被其他日志打印 | 搜索 `print` 与 `logger` 中的 token 关键词，纳入验收 |
