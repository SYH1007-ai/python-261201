# 前端认证与权限实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：让前端具备统一的身份状态、401/403 处理、菜单/路由/按钮权限控制与 403 页面，并完成用户/角色/权限页的 RBAC 改造。  
> **架构**：新增 AuthContext 统一保存 user/roles/permissions；`hasPermission` 驱动菜单、路由与按钮；`PermissionGuard` 负责路由级拦截；`apiClient` 区分 401 与 403；页面不再按角色名判断。  
> **技术栈**：React 19、TypeScript、React Router v7、Shadcn UI、Vite。  
> **依赖**：`auth-plan.md`、`user-plan.md`、`role-plan.md`、`permission-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 4.6、6.6。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 前端只做体验控制；后端权限校验是唯一安全边界。
- 统一使用 `hasPermission`，禁止 `role === 'admin'` 等角色名判断。
- 401 清 token/身份并跳登录；403 不退出登录，提示并刷新身份。
- 菜单、路由、按钮使用同一权限码，不得各自维护一套。
- Mock 数据必须使用 52+8 的 60 个目录码。
- 本期前端无测试运行器；以 TypeScript 构建、Lint 与手工验收为主；引入 Vitest 另立计划。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| token 过期访问页面 | 清 token/身份，跳 `/login`，登录后回跳 |
| 已登录但无路由权限 | 进入 `/403`，不退出登录、不清 token |
| 直接输入无权限 URL | 进入 `/403`，不白屏 |
| 刷新页面 | 调用 `/auth/me` 恢复身份，菜单不闪烁 |
| 权限被管理员收回后操作 | 接口 403 → 提示 → 刷新身份 → 按钮消失 |
| 无权限按钮 | 不渲染，不是仅禁用 |
| 新建用户 | 角色必选，未选不能提交 |
| 权限页 | 无新增/删除入口 |
| Mock 模式 | 使用 60 个目录码，不用 `*`/`agent:write` |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| `AuthGuard` | 只判断 token | 增加身份加载与路由权限 |
| `DashboardLayout` | 菜单写死、用户名写死“管理员” | 动态身份 + 菜单过滤 |
| `apiClient` | 只处理 HTTP 401 | 明确 401/403，403 不退出 |
| `Login` | 登录后跳 `/` | 保存身份、回跳原始地址 |
| `Users.tsx` | 创建无角色、列表无角色 | 角色必选、列表角色、分配角色 |
| `Roles.tsx` | 无系统标识 | 系统角色标识/删除禁用/admin 锁定 |
| `Permissions.tsx` | 完整 CRUD | 只读目录、仅编辑名称/描述 |
| 业务页面 | 按钮常显 | 按权限隐藏 |
| `/403` | 不存在 | 新增 |

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 创建 | `app/src/contexts/AuthContext.tsx` | 身份状态、hasPermission、刷新、退出 |
| 创建 | `app/src/hooks/usePermission.ts` | 页面使用的权限判断 Hook |
| 创建 | `app/src/components/PermissionGuard.tsx` | 路由级权限守卫 |
| 创建 | `app/src/pages/Forbidden.tsx` | 403 页面 |
| 修改 | `app/src/services/api/client.ts` | 401/403 分支 |
| 修改 | `app/src/services/api/auth.ts` | 登录返回身份、getMe |
| 修改 | `app/src/services/auth.ts` | Mock/API 切换保持 |
| 修改 | `app/src/pages/Login.tsx` | 保存身份、回跳 |
| 修改 | `app/src/components/AuthGuard.tsx` | 身份加载态 |
| 修改 | `app/src/App.tsx` | 路由权限、`/403` |
| 修改 | `app/src/layouts/DashboardLayout.tsx` | 动态身份、菜单过滤 |
| 修改 | `app/src/pages/system/Users.tsx` | 角色必选、列表角色、分配角色 |
| 修改 | `app/src/pages/system/Roles.tsx` | 系统标识、删除禁用、权限分组 |
| 修改 | `app/src/pages/system/Permissions.tsx` | 只读目录 |
| 修改 | 业务页面 | 按钮显隐 |
| 修改 | `app/src/services/mock/auth.ts`、`mock/data/system.ts` | Mock 身份与目录码 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 产出 | `AuthContext` | 无 | `user`、`roles`、`permissions`、`loading`、`refresh`、`logout` |
| 产出 | `usePermission` | 无 | `hasPermission`、`hasAnyPermission`、`hasAllPermissions` |
| 产出 | `PermissionGuard` | `permission`、`children` | 有权限渲染 children，否则 `/403` |
| 修改 | `authService.login` | LoginRequest | 保存 token + 身份 |
| 产出 | `authService.getMe` | 无 | 拉取 `/auth/me` 并更新身份 |
| 修改 | `apiClient` | 请求 | 401 清身份跳登录；403 抛专用错误 |
| 产出 | `Forbidden` | 无 | 403 页面 |

---

## Task 1: AuthContext 与身份状态

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建 | `app/src/contexts/AuthContext.tsx` | 全局认证状态 |
| 创建 | `app/src/hooks/usePermission.ts` | 权限判断 Hook |
| 测试 | 手工 + `npm run build` | 类型与行为 |

**步骤**

- [ ] **Step 1: 定义验收断言**

在计划中明确：

1. 登录后 context 含 user/roles/permissions；
2. 刷新后能通过 `/auth/me` 恢复；
3. `hasPermission` 对超管恒真、对普通用户按集合判断；
4. 退出后清空；
5. 未登录时 `loading` 为 false，user 为空。

- [ ] **Step 2: 运行构建确认当前不可用**

运行：`npm run build`（在 `app/` 下）  
预期：当前无 AuthContext，页面仍写死身份。

- [ ] **Step 3: 实现 AuthContext**

- 创建 Provider，初始从 localStorage 读取 token；
- 有 token 时调用 `authService.getMe()`；失败按 401 处理；
- 暴露 user/roles/permissions/loading/refresh/logout；
- `hasPermission` 判断：超管直接 true；否则 permissions 包含 code；
- `usePermission` 从 context 读取，页面不直接访问 context；
- 不引入新的状态管理库。

- [ ] **Step 4: 验证**

运行：`npm run build` 与 `npm run lint`  
预期：通过；手工验证登录/刷新/退出。

- [ ] **Step 5: 提交**

提交信息：`前端认证上下文与权限判断`

---

## Task 2: API 客户端 401/403

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/services/api/client.ts` | 错误分支 |
| 修改 | `app/src/services/api/auth.ts` | 登录身份、getMe |
| 测试 | 手工 | 过期 token、无权限 |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. HTTP 401 → 清 token/身份，跳 `/login`，记录回跳；
2. HTTP 403 → 抛 `ForbiddenError`，不清 token，不跳登录；
3. 响应体 code 403（兼容旧后端）也按 403 处理；
4. 业务码 400/409 → 抛业务错误，页面提示；
5. 登录成功保存返回的 user/roles/permissions；
6. `getMe` 调用 `/auth/me`。

- [ ] **Step 2: 运行构建确认当前不可用**

运行：`npm run build`  
预期：当前只处理 HTTP 401，403 走通用错误。

- [ ] **Step 3: 实现**

- `handleResponse` 先判断 HTTP 401/403，再判断业务码；
- 401 调用统一的 `clearAuthAndRedirect`；
- 403 抛出可识别的 `ForbiddenError`，由页面/全局处理；
- `login` 保存 token 与身份；`getMe` 更新身份；
- `logout` 清 token、身份、权限。

- [ ] **Step 4: 验证**

运行：`npm run build` 与 `npm run lint`；手工模拟过期 token 与 403。  
预期：401 跳登录；403 留在页面。

- [ ] **Step 5: 提交**

提交信息：`前端 API 客户端区分 401 与 403`

---

## Task 3: AuthGuard、PermissionGuard 与 403 页面

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/components/AuthGuard.tsx` | 加载态、未登录跳转 |
| 创建 | `app/src/components/PermissionGuard.tsx` | 路由权限 |
| 创建 | `app/src/pages/Forbidden.tsx` | 403 页面 |
| 修改 | `app/src/App.tsx` | `/403` 与路由权限 |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. 未登录访问受保护路由 → `/login`，保留 from；
2. 身份加载中 → 全屏加载，不渲染业务菜单；
3. 已登录无权限 → `/403`；
4. `/403` 显示页面名、缺失权限、返回工作台；
5. 403 不提供退出登录按钮。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev`，未登录访问 `/agents`、已登录无权限访问 `/system/users`。  
预期：当前只判断 token，无权限可进入。

- [ ] **Step 3: 实现**

- AuthGuard 使用 AuthContext 的 loading/user；
- PermissionGuard 接收 permission 或 anyOf；无权限渲染 Navigate 到 `/403`；
- App.tsx 为每个路由包裹 PermissionGuard，按 6.6.6 映射；
- 新增 `/403` 路由，位于主布局内。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工逐路由验证 admin/operator/viewer/无角色。  
预期：符合 6.6.6。

- [ ] **Step 5: 提交**

提交信息：`前端路由权限守卫与 403 页面`

---

## Task 4: 菜单过滤与动态身份

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/layouts/DashboardLayout.tsx` | 动态身份、菜单权限 |
| 测试 | 手工 | 四类账号菜单 |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. 用户名/邮箱/头像来自 AuthContext；
2. 菜单项声明权限，按 `hasPermission` 过滤；
3. 系统管理分组在子项全无权限时隐藏；
4. 无角色用户只看到工作台、个人中心、设置；
5. 菜单不闪烁（身份加载完成后再渲染）。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev`  
预期：当前菜单常显、身份写死“管理员”。

- [ ] **Step 3: 实现**

- 菜单数据结构增加 permission 字段；
- 渲染前过滤；
- 系统管理子菜单逐个判断；
- 用户区域读取 AuthContext；
- 退出调用 `authService.logout` 并清上下文。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工四类账号。  
预期：菜单符合 6.6.3。

- [ ] **Step 5: 提交**

提交信息：`前端菜单权限过滤与动态身份`

---

## Task 5: 用户管理页

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/pages/system/Users.tsx` | 角色必选、列表角色、分配角色 |
| 修改 | `app/src/services/api/system.ts` | `BackendUser.roles`、`createUser.role_ids` |
| 测试 | 手工 | 创建/列表/分配/自保护 |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. 新建用户弹窗有角色多选，必选至少一个；
2. 未选角色时提交按钮不可用或提交报错；
3. 列表展示用户角色；
4. 分配角色弹窗可替换角色；
5. 自己不可删除（按钮隐藏或禁用并提示）；
6. 删除按钮按 `user:delete` 显隐，分配按钮按 `user:assign_role`。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev` → 用户管理。  
预期：创建无角色、列表无角色、无自保护。

- [ ] **Step 3: 实现**

- `BackendUser` 增加 roles；
- `createUser` 请求体增加 role_ids；
- 表单增加角色多选，加载角色列表（需要 `role:read`；依赖规则由后端保证）；
- 列表增加角色列；
- 分配角色调用现有接口；
- 当前用户 id 来自 AuthContext，隐藏自己的删除按钮；
- 按钮按权限渲染。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工 admin/operator/viewer。  
预期：operator/viewer 看不到系统管理；admin 可创建带角色用户。

- [ ] **Step 5: 提交**

提交信息：`用户管理页角色必选与权限控制`

---

## Task 6: 角色管理页

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/pages/system/Roles.tsx` | 系统标识、admin 锁定、分组 |
| 修改 | `app/src/services/api/system.ts` | `BackendRole.is_system` |
| 测试 | 手工 | 系统角色/分配权限 |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. 系统角色显示“系统”标识；
2. 系统角色删除按钮禁用；
3. admin 角色权限只读；
4. 分配权限按 module 分组，支持全选；
5. 非超管看不到修改系统角色的入口（或提交后显示 403 提示）；
6. 越权授予被后端拒绝时显示明确错误。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev` → 角色管理。  
预期：无系统标识，可删 admin。

- [ ] **Step 3: 实现**

- 类型增加 is_system；
- 系统角色徽标；
- 删除按钮按 is_system 与 `role:delete` 控制；
- admin 权限分配入口只读；
- 权限选择弹窗按 module 分组，全选/清空；
- 捕获 403/400/409 并提示。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工 admin/非超管管理员。  
预期：符合 6.4.6/6.4.8。

- [ ] **Step 5: 提交**

提交信息：`角色管理页系统角色与权限分组`

---

## Task 7: 权限管理页

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/pages/system/Permissions.tsx` | 只读目录 |
| 修改 | `app/src/services/api/system.ts` | `BackendPermission.module/is_system` |
| 测试 | 手工 | 列表/编辑/无新增删除 |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. 列表展示权限码、名称、模块、描述；
2. 可按模块筛选；
3. 仅允许编辑名称/描述；
4. 无新增/删除入口；
5. 非 admin 不可见系统管理菜单（由菜单过滤保证）；
6. 权限数量为 60（迁移后）。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev` → 权限管理。  
预期：有新增/删除按钮。

- [ ] **Step 3: 实现**

- 移除新增/删除按钮与相关弹窗；
- 编辑弹窗只保留名称/描述；
- 增加模块筛选；
- 类型增加 module/is_system；
- 按钮按 `permission:update` 显隐。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工编辑名称/描述。  
预期：无新增/删除；编辑成功。

- [ ] **Step 5: 提交**

提交信息：`权限管理页只读目录`

---

## Task 8: 业务页面按钮权限

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | Agent 页面 | 新建/编辑/删除/启停/发布/回滚 |
| 修改 | 模型/供应商页面 | 新增/编辑/删除/测试 |
| 修改 | Prompt 页面 | 新建/编辑/删除/发布/回滚 |
| 修改 | 知识库页面 | 新建/编辑/删除/配置/上传/删除文档/重试/分段编辑 |
| 修改 | 工具页面 | 注册/编辑/删除/测试/启停 |
| 测试 | 手工 | 四类账号按钮 |

**步骤**

- [ ] **Step 1: 定义验收断言**

逐页对照 6.6.4：

1. 无权限按钮不渲染；
2. 只读角色看不到写按钮；
3. operator 在 Agent/Prompt/KB/Tool/文档/分段可见写按钮，模型/供应商只读；
4. admin 全量；
5. 无角色用户看不到业务菜单。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev`，逐页检查。  
预期：按钮常显。

- [ ] **Step 3: 实现**

- 每个操作入口用 `hasPermission` 包裹；
- 批量操作同样按权限；
- 详情页/版本页的回滚、发布按钮同样处理；
- 不按角色名判断。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工四类账号逐页。  
预期：符合 6.6.4。

- [ ] **Step 5: 提交**

提交信息：`业务页面按钮权限控制`

---

## Task 9: 登录回跳与 Mock 对齐

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `app/src/pages/Login.tsx` | 保存身份、回跳 |
| 修改 | `app/src/services/mock/auth.ts` | Mock 身份与 60 个码 |
| 修改 | `app/src/services/mock/data/system.ts` | 目录码 |
| 测试 | 手工 | 登录、回跳、Mock |

**步骤**

- [ ] **Step 1: 定义验收断言**

1. 登录成功后跳回 `from` 或 `/`；
2. 登录响应保存身份；
3. Mock 登录返回 admin 身份与 60 个目录码；
4. Mock 数据不再出现 `*`、`agent:write`、`knowledge:write`；
5. Mock 模式仍可开发；真实模式验收。

- [ ] **Step 2: 验证当前行为**

运行：`npm run dev`  
预期：登录后固定跳 `/`；Mock 权限码不规范。

- [ ] **Step 3: 实现**

- Login 读取 location.state.from；
- 登录后调用 context 的 set/refresh；
- Mock auth 返回完整身份；
- Mock 权限数据改为目录码。

- [ ] **Step 4: 验证**

运行：`npm run build`；手工登录回跳；Mock 模式页面可开。  
预期：符合 6.6.7。

- [ ] **Step 5: 提交**

提交信息：`登录回跳与 Mock 权限对齐`

---

## Task 10: 前端手工验收

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 验收 | 浏览器 | 四类账号 |

**步骤**

- [ ] **Step 1: 准备账号**

admin/operator/viewer/无角色各一个；`VITE_USE_MOCK=false`。

- [ ] **Step 2: 逐项验收**

按 6.8.2 的 FE-01 至 FE-15 执行，记录结果。

- [ ] **Step 3: 回归**

检查登录、退出、刷新、回跳、直接 URL、403、菜单、按钮、用户/角色/权限页。

- [ ] **Step 4: 构建与 Lint**

运行：`npm run build`、`npm run lint`  
预期：通过。

- [ ] **Step 5: 提交验收记录**

在 `acceptance-plan.md` 中勾选前端项；提交信息：`前端 RBAC 手工验收`

---

## 验收清单

- [ ] AuthContext 保存/恢复/清理身份；
- [ ] 401 跳登录、403 不退出；
- [ ] 路由守卫与 403 页面；
- [ ] 菜单过滤与动态身份；
- [ ] 用户页角色必选/列表角色/自保护；
- [ ] 角色页系统标识/admin 锁定/分组；
- [ ] 权限页只读；
- [ ] 业务按钮按权限隐藏；
- [ ] 登录回跳；
- [ ] Mock 使用 60 个目录码；
- [ ] `npm run build` / `npm run lint` 通过。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 前端无测试运行器 | 以构建/Lint/手工验收为主；后续引入 Vitest |
| 菜单闪烁 | 身份加载完成后再渲染布局 |
| 权限过期 | 403 时刷新身份；刷新页面拉 `/auth/me` |
| 403 误清 token | 401/403 分支严格区分 |
| Mock 掩盖真实问题 | 安全验收必须 `VITE_USE_MOCK=false` |
