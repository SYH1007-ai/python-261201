# 认证模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：登录时下发当前用户的角色与权限，新增 `/auth/me`，并保证 401 语义与 token 脱敏。  
> **架构**：`AuthService` 负责登录与身份组装；登录响应与 `/auth/me` 共用同一身份结构；权限集合来自 RBAC 核心的有效权限计算；401 由 `AuthException` 统一处理。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、Pydantic v2、PyJWT、bcrypt、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 3.5、6.5.4、6.5.6、6.5.9。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 登录响应必须包含 `access_token`、`token_type`、`user`、`roles`、`permissions`。
- token 只保留用户标识，不写入角色/权限。
- 登录表单错误（验证码/密码/禁用）仍为 HTTP 200 + 现有业务码，不要改成 401。
- 禁止在日志/控制台输出 token、密码、验证码。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 用户没有任何角色 | 登录成功，`roles=[]`、`permissions=[]`，不报错 |
| 用户是多角色 | `permissions` 为并集且去重 |
| 超级管理员 | `permissions` 为全部 60 个目录码 |
| `GET /auth/me` 无 token | HTTP 401 + code 401 |
| 登录密码错误 | HTTP 200 + 现有业务码 10003，不返回 401 |
| 账号禁用 | 登录返回业务码 10004；已有 token 访问返回 401 |
| token 出现在日志 | 验收失败；必须脱敏 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| `POST /auth/login` | 只返回 access_token/token_type | 增加 user/roles/permissions |
| `GET /auth/me` | 不存在 | 新增，仅登录 |
| `GET /users/me` | 已有基础用户信息 | 保留兼容，不扩展 |
| token 日志 | `auth/service.py` 打印 token | 移除 |
| 401 | `BizException` HTTP 200 | 使用 `AuthException` |

**不在本计划**：用户 CRUD、角色/权限治理、前端登录页（由 `user-plan.md`、`role-plan.md`、`permission-plan.md`、`frontend-rbac-plan.md` 完成）。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/auth/schema.py` | `UserIdentity`、`TokenResponse`、`MeResponse`（`RoleBrief` 从 role 模块导入） |
| 修改 | `src/modules/auth/service.py` | 身份组装、登录响应、移除 token 日志 |
| 修改 | `src/modules/auth/api.py` | 新增 `GET /me` |
| 测试 | `test/test_auth_identity.py` | 登录身份、me、错误码、脱敏 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 消费 | `RoleBrief`（来自 `src/modules/role/schema.py`） | 无 | `id`、`code`、`name` |
| 产出 | `UserIdentity` | 无 | `id`、`username`、`email`、`is_superuser`、`is_active` |
| 产出 | `TokenResponse` | 无 | `access_token`、`token_type`、`user`、`roles`、`permissions` |
| 产出 | `MeResponse` | 无 | `user`、`roles`、`permissions` |
| 产出 | `build_user_identity` | `user: User` | 组装身份；permissions 去重排序 |
| 修改 | `AuthService.login` | `LoginRequest` | `TokenResponse`，包含身份 |
| 产出 | `GET /auth/me` | 当前用户依赖 | `MeResponse` |

---

## Task 1: 身份 Schema

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/auth/schema.py` | 新增身份结构 |
| 测试 | `test/test_auth_identity.py` | 序列化与默认值 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_identity_schema_serializes`、`test_identity_schema_allows_empty_permissions`，断言：

1. `UserIdentity` 包含 id、username、email、is_superuser、is_active；
2. `RoleBrief` 复用 `src/modules/role/schema.py` 的结构（id/code/name），不重复定义；
3. `TokenResponse` 包含 access_token、token_type、user、roles、permissions；
4. `permissions` 默认为空列表，允许空角色用户；
5. `MeResponse` 不包含 access_token。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_auth_identity.py -k "identity_schema" -v`  
预期：FAIL，schema 字段不存在。

- [ ] **Step 3: 实现 Schema**

在 `src/modules/auth/schema.py` 中增加 `UserIdentity`、`TokenResponse`、`MeResponse`；`RoleBrief` 从 `src/modules/role/schema.py` 导入，不重复定义；字段类型与 V3 6.5.4 一致；`permissions` 使用字符串列表。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_auth_identity.py -k "identity_schema" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`认证身份 Schema`

---

## Task 2: 身份组装与登录响应

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/auth/service.py` | `build_user_identity`、`login` |
| 测试 | `test/test_auth_identity.py` | 多角色、无角色、超管 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_login_returns_identity`、`test_login_permissions_union_and_dedup`、`test_login_superuser_gets_all_60`、`test_login_user_without_roles_gets_empty_permissions`，断言：

1. 登录响应含 user/roles/permissions；
2. 多角色权限并集去重；
3. 超管 permissions 长度 60；
4. 无角色 permissions 为空列表；
5. roles 只含 id/code/name，不嵌套完整 permissions，避免响应过大。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_auth_identity.py -k "login_returns or permissions_union or superuser_gets or without_roles" -v`  
预期：FAIL，登录只返回 token。

- [ ] **Step 3: 实现身份组装**

在 `AuthService` 中：

- 新增 `build_user_identity(user)`：用 RBAC 核心的 `get_user_permission_codes` 计算权限，去重排序；把 roles 转为 `RoleBrief`；
- `login` 在生成 token 后组装身份，返回扩展后的 `TokenResponse`；
- 不修改 token payload；不修改验证码/密码校验逻辑。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_auth_identity.py -k "login_returns or permissions_union or superuser_gets or without_roles" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`认证登录下发角色与权限`

---

## Task 3: `/auth/me`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/auth/api.py` | 新增路由 |
| 测试 | `test/test_auth_identity.py` | 401/200/身份一致 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_auth_me_requires_login`、`test_auth_me_returns_same_identity`，断言：

1. 无 token → HTTP 401 + code 401；
2. 有效 token → HTTP 200，user/roles/permissions 与登录响应一致；
3. 无角色用户 → permissions 为空列表；
4. 不返回 access_token。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_auth_identity.py -k "auth_me" -v`  
预期：FAIL，路由不存在。

- [ ] **Step 3: 实现路由**

在 `src/modules/auth/api.py` 增加 `GET /me`，使用 `Depends(get_current_user)`，复用 `build_user_identity`，返回 `ResponseSchema[MeResponse]`。不要求业务权限。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_auth_identity.py -k "auth_me" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`认证新增 auth/me`

---

## Task 4: 登录错误与 token 脱敏

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/auth/service.py` | 移除 token 日志 |
| 测试 | `test/test_auth_identity.py` | 错误码与脱敏 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_login_failures_keep_business_codes`、`test_login_does_not_log_token`，断言：

1. 验证码错误 → HTTP 200 + 10001；
2. 用户不存在 → 10002；
3. 密码错误 → 10003；
4. 账号禁用 → 10004；
5. 登录成功与失败过程中，日志/控制台不出现 token 字符串。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_auth_identity.py -k "login_failures or does_not_log" -v`  
预期：FAIL，存在 token 日志或错误码被改成 401。

- [ ] **Step 3: 实现修改**

- 移除 `logger.info` 中的 token 输出；
- 保留现有业务码与 HTTP 200 行为；
- 仅在调试需要时记录 user id，不记录 token；
- 检查 `deps.py` 的 token 打印已由 `rbac-core-plan` 移除，回归验证。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_auth_identity.py -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`认证错误码保持与 token 脱敏`

---

## Task 5: 登录成功/失败审计

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/auth/service.py` | 登录审计 |
| 测试 | `test/test_auth_identity.py` | 审计字段与脱敏 |

**接口**

- 消费：`audit_event`。
- 产出：登录成功写 `login_success`，登录失败写 `login_failure`；字段含用户名、用户 id（成功时）、结果、失败原因、IP/UA（若请求可用）。

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_login_success_is_audited`、`test_login_failure_is_audited`、`test_login_audit_has_no_secrets`，断言：

1. 成功登录产生 `login_success`，含用户 id 与用户名；
2. 失败登录产生 `login_failure`，含用户名、失败原因（验证码/用户不存在/密码错误/禁用）；
3. 两类日志都不含 password、token、captcha_code 明文；
4. 不影响现有业务码与响应结构。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_auth_identity.py -k "login_success_is_audited or login_failure_is_audited" -v`  
预期：FAIL。

- [ ] **Step 3: 实现审计**

在 `AuthService.login` 的成功与各失败分支调用 `audit_event`；请求/IP/UA 可通过路由层传入或在 Service 中接收可选 Request；失败原因使用固定枚举字符串，不拼接原始异常。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_auth_identity.py -k "audited" -v`  
预期：PASS；再跑认证全部测试。

- [ ] **Step 5: 提交**

提交信息：`认证登录审计`

---

## 验收清单

- [ ] 登录响应包含 user/roles/permissions；
- [ ] 多角色并集去重；
- [ ] 超管 60 个权限；
- [ ] 无角色用户 permissions 为空；
- [ ] `/auth/me` 401/200 正确；
- [ ] 登录错误保持现有业务码与 HTTP 200；
- [ ] 登录成功/失败均有审计日志，且不含敏感信息；
- [ ] token 不出现在日志/控制台；
- [ ] `/users/me` 仍可用。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 登录响应变大 | roles 只带 id/code/name；permissions 为字符串列表 |
| 旧前端只读 access_token | 新增字段向后兼容；旧字段不变 |
| 超管权限计算依赖目录 | 使用 RBAC 核心的 60 个目录码 |
| 错误码被误改为 401 | 专门测试登录失败仍为 HTTP 200 |
