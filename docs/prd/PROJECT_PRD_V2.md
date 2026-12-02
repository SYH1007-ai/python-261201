# 辰光 Agent 平台产品需求文档 V2

## RBAC 权限体系补齐

> **文档版本**：V2.0  
> **文档状态**：用户终审通过（2026-12-02）  
> **编写日期**：2026-12-01  
> **基线文档**：[docs/PROJECT_SPEC.md](../PROJECT_SPEC.md)（V1）  
> **需求类型**：权限体系补齐，不新增业务功能  
> **适用范围**：后端 `src/`、前端 `app/`  
> **评审流程**：自动审核 → 用户审核 → 审核通过后提交本地仓库并推送 GitHub

---

## 0. 摘要

一句话：**让“角色 → 权限 → 接口 → 页面”真正闭环，确保新建用户只能看到并操作被明确授权的功能。**

本期交付的不是“给接口加一个装饰器”，而是五个层面的完整闭环：

1. **权限目录**：把 `agent:*`、`model:*` 这类无法执行的通配码，替换为可逐项授予的细粒度权限码。
2. **后端鉴权**：所有业务接口必须“已登录 + 拥有对应权限”双校验，401 与 403 语义明确。
3. **身份下发**：登录和页面刷新时，后端返回当前用户的角色与权限集合。
4. **前端控制**：菜单、路由、操作按钮按权限显隐；无权限访问进入 403 页面，不退出登录。
5. **治理保护**：系统角色、超级管理员、越权授予、自锁风险有明确规则，避免“权限补上了，管理员却被锁死”。

### 0.1 本期不做什么

- 不做数据行级隔离（例如“运营只能看自己创建的 Agent”）。
- 不做组织/部门/多租户。
- 不做 SSO、LDAP、OAuth 第三方登录。
- 不做 API Key 的权限范围控制（API Key 后端接口本期不实现）。
- 不做完整的审计日志页面与审计数据表（本期只要求结构化日志留痕）。

以上内容在第十节“范围边界与后续演进”中说明。

---

## 1. 背景与现状

### 1.1 为什么现在做

V1 文档将 RBAC 模块标记为“✅ 已实现”，但实际实现的是**数据模型和后台 CRUD**，并未完成**鉴权闭环**：

- 管理员可以创建用户、创建角色、给角色分配权限；
- 但新建出来的用户登录后，系统没有任何地方检查他的角色和权限；
- 任何一个知道接口地址的人，即使不登录，也能直接调用用户管理、角色管理、Agent 管理等接口。

换句话说，当前系统只有“权限数据的维护界面”，没有“权限数据的执行机制”。这不是一个安全缺口的小问题，而是整个平台权限模型没有落地。

### 1.2 现状盘点

| 能力 | 当前状态 | 证据 |
|---|---|---|
| 用户 / 角色 / 权限三表及 M:N 关联 | ✅ 已有 | [role/model.py](../../src/modules/role/model.py)、[user/model.py](../../src/modules/user/model.py)、[permission/model.py](../../src/modules/permission/model.py) |
| 用户 / 角色 / 权限 CRUD | ✅ 已有 | [user/api.py](../../src/modules/user/api.py)、[role/api.py](../../src/modules/role/api.py)、[permission/api.py](../../src/modules/permission/api.py) |
| 登录、JWT、验证码 | ✅ 已有 | [auth/service.py](../../src/modules/auth/service.py)、[deps.py](../../src/core/deps.py) |
| 后端接口鉴权 | ❌ 几乎为零 | 全部路由中只有 `GET /users/me` 和知识库上传接口使用了 `get_current_user`，没有任何权限校验 |
| 登录返回角色/权限 | ❌ 未实现 | 登录只返回 `access_token`（[auth/service.py:45](../../src/modules/auth/service.py#L45)） |
| 前端路由/菜单/按钮鉴权 | ❌ 未实现 | [AuthGuard.tsx:11](../../app/src/components/AuthGuard.tsx#L11) 只判断 token；菜单写死在 [DashboardLayout.tsx:34](../../app/src/layouts/DashboardLayout.tsx#L34) |
| 401 / 403 区分 | ❌ 未实现 | 后端 `BizException` 统一返回 HTTP 200（[exceptions.py:28](../../src/core/exceptions.py#L28)）；前端只处理 HTTP 401（[client.ts:25](../../app/src/services/api/client.ts#L25)） |
| 权限码可执行性 | ❌ 不可用 | 种子权限是 `agent:*`、`model:*` 等通配码（[init_data.py:31](../../init_data.py#L31)），没有匹配规则 |
| 新建用户默认授权 | ❌ 无约束 | 创建用户不要求角色（[user/service.py:15](../../src/modules/user/service.py#L15)），新用户没有任何角色 |
| 角色 / 权限管理保护规则 | ❌ 无 | 可删除 admin 角色、可删除正在使用的权限、可删除自己、可移除最后一个管理员 |
| 权限变更审计 | ❌ 无 | 仅有请求日志中间件，没有 RBAC 变更留痕 |

### 1.3 问题清单

按影响程度排序：

| 编号 | 问题 | 影响 | 优先级 |
|---|---|---|---|
| P0-1 | 业务接口匿名可调用 | 数据泄露、越权修改、删除 | 最高 |
| P0-2 | 登录后前端不知道用户是谁、能做什么 | 所有用户看到同一套菜单，无法区分角色 | 最高 |
| P0-3 | 权限码是通配符，无法逐接口执行 | 即使加了校验也无法判断“这个用户能否创建 Agent” | 最高 |
| P1-1 | 新建用户没有角色 | 用户创建后无法使用任何业务功能，或（更糟）默认拥有全部功能 | 高 |
| P1-2 | 前端只判断 token | 未授权用户仍可通过直接输入 URL 进入页面 | 高 |
| P1-3 | 401 / 403 语义不清 | token 过期不跳登录；无权限被当成普通错误 | 高 |
| P1-4 | 没有自锁保护 | 管理员可能删掉 admin 角色或最后一个超管 | 高 |
| P2-1 | 权限管理页可随意增删权限 | 建出来的权限不绑定接口，给管理员错误预期 | 中 |
| P2-2 | 权限变更无审计 | 出问题无法追溯谁改了权限 | 中 |
| P2-3 | 前端用户信息写死“管理员” | 所有角色都显示成管理员，误导用户 | 中 |

### 1.4 本期要解决的核心矛盾

**“权限数据已经存在”与“权限数据没有执行”之间的矛盾。**

V2 不重新设计 RBAC 概念，而是在现有三表模型上补齐执行链路，并把权限目录从“演示用通配码”升级为“与接口一一对应的可执行权限点”。

---

## 2. 目标与非目标

### 2.1 目标

| 编号 | 目标 | 说明 |
|---|---|---|
| G1 | 所有业务接口默认拒绝匿名访问 | 除公开白名单外，任何接口未登录一律 401 |
| G2 | 所有业务接口按权限码校验 | 已登录但无权限一律 403，前端可识别 |
| G3 | 登录即下发身份与权限 | 登录响应和 `/auth/me` 返回用户、角色、权限码集合 |
| G4 | 前端菜单 / 路由 / 按钮与权限一致 | 无权限的入口不显示，直接访问 URL 进入 403 |
| G5 | 新建用户必须显式授权 | 创建用户时至少选择一个角色，前后端双重校验 |
| G6 | 权限变更即时生效 | 不要求用户重新登录，下一次请求即按最新权限判定 |
| G7 | 关键管理操作有保护规则 | 系统角色、最后一个超管、自己、越权授予均受保护 |
| G8 | 权限变更可追溯 | 关键 RBAC 操作写入结构化日志 |

### 2.2 成功标准

| 指标 | 目标值 |
|---|---|
| 需鉴权接口的权限码覆盖率 | 100%（70 个需权限接口全部声明权限码，无超管专属例外） |
| 匿名可访问的业务接口 | 0 个（公开白名单除外） |
| 四类账号验收通过率 | admin / operator / viewer / 无角色，全部符合权限矩阵 |
| 权限变更生效延迟 | ≤ 1 个请求（无需重新登录） |
| 401 / 403 区分准确率 | 100%，403 不触发退出登录 |
| 新建用户无角色被创建 | 0 次（接口层直接拒绝） |
| 现有 admin 业务演示流程回归 | 0 回归（V2 有意变更除外，见 2.4） |

### 2.3 非目标

1. 不做数据行级权限（`data_scope`：全部 / 本部门 / 仅本人）。
2. 不做组织架构、部门、多租户隔离。
3. 不做 SSO / LDAP / OAuth 登录。
4. 不做 API Key 的权限范围控制。
5. 不做字段级权限（例如隐藏手机号字段）。
6. 不做审批流（例如“申请权限 → 管理员审批”）。
7. 不做完整的审计日志数据表与审计页面。
8. 不做权限的定时生效 / 有效期。
9. 不做前端实时推送权限变更。

### 2.4 反目标（做到也算失败）

- **只在前端隐藏按钮，后端不校验。** 这是“视觉权限”，不是安全权限；必须后端兜底。
- **把权限写死在 JWT 里且不刷新。** 权限变更后用户必须重新登录才能生效，不符合 G6。
- **每个页面按角色名判断。** 例如 `if (role === 'admin')`；必须按权限码判断，否则新增角色就要改代码。
- **超级管理员被锁死。** 删掉 admin 角色、删掉最后一个超管、移除自己的管理权限，都必须被拒绝。
- **权限码与接口脱节。** 数据库里有权限、代码里没有对应校验，或代码里校验的权限码在数据库里不存在，都算失败。
- **破坏现有 admin 业务演示流程。** 演示账号 `admin / 123456` 必须仍然可以完成 V1 的业务操作（Agent、模型、Prompt、知识库、工具、用户、角色的增删改查）。以下属于 V2 有意变更，不算回归：
  - 权限管理页新增/删除入口下线；
  - 系统角色、自己、最后一个超管不可删除；
  - 认证/权限错误从 HTTP 200 + 业务码改为 HTTP 401/403。

---

## 3. 角色与场景

### 3.1 角色定义

| 角色 | 类型 | 定位 | 默认权限范围 |
|---|---|---|---|
| 超级管理员（`admin` 角色 + `is_superuser=true`） | 内置系统角色 | 平台所有者、应急恢复 | 全部权限，且绕过所有权限校验 |
| 管理员（被授予 `admin` 角色但非超管） | 内置系统角色 | 日常平台管理 | 全部权限码，但不能修改系统角色、不能授予 admin 角色 |
| 运营人员（`operator`） | 内置系统角色 | 日常业务操作 | Agent、Prompt、知识库、工具、文档、分段的全量操作；模型/供应商只读；无系统管理 |
| 只读访客（`viewer`） | 内置系统角色 | 查看与审核 | 业务模块只读；无任何写操作；无系统管理 |
| 自定义角色 | 管理员创建 | 按需授权 | 由超级管理员/具备角色管理权限的用户按权限码组合 |
| 无角色用户 | 历史数据或异常数据 | 受限登录 | 仅工作台、个人中心、设置；业务菜单全部隐藏 |

> 说明：`admin`、`operator`、`viewer` 为系统内置角色，`is_system=true`。系统角色不可删除，`code` 不可修改。

### 3.2 核心用户故事

| 编号 | 角色 | 用户故事 | 关键验收 |
|---|---|---|---|
| US-01 | 任意用户 | 登录后我能看到自己的姓名、邮箱、角色，而不是所有人都显示“管理员” | 登录响应含身份；布局右上角显示真实信息 |
| US-02 | 无角色用户 | 我登录后只能看到工作台和个人中心，业务菜单不可见 | 菜单为空；直接访问业务 URL 进入 403 |
| US-03 | 管理员 | 创建用户时我必须至少选择一个角色，否则无法提交 | 前端表单校验 + 后端 HTTP 200 + code 400 |
| US-04 | 运营人员 | 我能使用 Agent、Prompt、知识库、工具的全部业务功能，但看不到系统管理 | 业务接口 200；用户/角色/权限接口 403；系统菜单隐藏 |
| US-05 | 只读访客 | 我能查看业务数据，但看不到新增、编辑、删除、发布按钮 | 写接口 403；写按钮不渲染 |
| US-06 | 超级管理员 | 我可以访问所有页面和接口，包括系统管理（自锁保护类操作除外） | 全部接口 200；删除自己/最后一个超管等自锁操作 403 |
| US-07 | 越权用户 | 我绕过前端直接调用接口，也会被后端拒绝 | 匿名 401；无权限 403 |
| US-08 | 权限管理员 | 我给角色增删权限后，受影响用户下一次请求立即生效 | 无需重新登录；下一次请求按新权限判定 |
| US-09 | 超级管理员 | 我无法删除最后一个超管、无法删除自己、无法删除系统角色 | 对应操作返回 403 / 明确业务错误 |
| US-10 | 权限管理员 | 我不能把自己没有的权限授予别人 | 越权授予返回 403 |
| US-11 | 任意用户 | token 过期时我被要求重新登录；无权限时我留在系统内看到 403 提示 | 401 清 token 跳登录；403 不退出登录 |
| US-12 | 任意用户 | 我能看到的菜单、能进入的页面、能点的按钮三者一致 | 同一权限码驱动三处 |

### 3.3 关键场景走查

**场景 A：管理员新建一个“运营人员”**

1. 管理员进入「系统管理 → 用户管理」，点击「新建用户」。
2. 填写用户名、邮箱、密码，并在角色多选框中勾选「运营人员」。
3. 提交成功。列表展示该用户的角色为「运营人员」。
4. 该用户登录后：
   - 侧边栏显示 Agent、模型、Prompt、知识库、工具、对话日志、数据统计；
   - 不显示「系统管理」；
   - 可以创建/编辑/删除 Agent，但不能进入用户管理。
5. 该用户直接请求 `POST /api/v1/users` → 403。

**场景 B：只读访客尝试删除 Agent**

1. 只读访客登录，能看到 Agent 列表。
2. Agent 列表页不显示「新建」「编辑」「删除」按钮。
3. 用户通过浏览器直接请求 `DELETE /api/v1/agents/1` → 后端返回 403。
4. 前端显示“无权限执行此操作”，不退出登录。

**场景 C：超级管理员被降级保护**

1. 系统只有一个 `is_superuser=true` 的 admin 账号。
2. 管理员尝试删除自己 → 被拒绝。
3. 若后续提供“取消超级管理员身份”的能力，取消自己的最后一个超管身份 → 被拒绝。
4. 管理员尝试删除 `admin` 角色 → 被拒绝。

**场景 D：权限变更即时生效**

1. 运营人员当前有 `agent:create` 权限，正在使用系统。
2. 超级管理员在「角色管理」中移除运营人员的 `agent:create`。
3. 运营人员下一次点击「新建 Agent」→ 后端 403；前端收到 403 后刷新身份，按钮消失。
4. 运营人员无需退出重新登录。

---

## 4. 权限模型

### 4.1 模型关系

```text
用户 User ──< user_roles >── 角色 Role ──< role_permissions >── 权限 Permission
   │                            │                                │
   │ is_superuser               │ is_system                      │ module
   │ is_active                  │ code（唯一、不可改）            │ code（唯一、不可改）
   └─ 有效权限 = 所有角色权限的并集；is_superuser=true 时视为拥有全部权限
```

### 4.2 权限判定规则

| 编号 | 规则 | 说明 |
|---|---|---|
| R1 | 默认拒绝 | 未明确授予的权限一律视为没有 |
| R2 | 多角色并集 | 用户拥有多个角色时，有效权限是所有角色权限的并集 |
| R3 | 超管绕过 | `is_superuser=true` 且 `is_active=true` 的用户通过所有权限校验 |
| R4 | 无否定权限 | 本期不支持“拒绝某权限”，只做加法 |
| R5 | 权限码静态绑定 | 权限码与后端接口一一对应，由系统预置，不允许随意新增 |
| R6 | 后端为准 | 前端隐藏只是体验优化，最终以接口校验结果为准 |
| R7 | 实时判定 | 每次请求从数据库读取用户角色与权限，权限变更下一次请求生效 |
| R8 | 禁用即失效 | 用户 `is_active=false` 时，已有 token 也不可用，返回 401。本期不提供修改 `is_active` 的接口，但现有校验保留 |

### 4.3 权限码规范

- 格式：`资源:动作`，全小写，使用下划线连接多词动作，例如 `user:assign_role`。
- 禁止通配符：不再使用 `agent:*`、`model:*`；必须逐项列出。
- 唯一性：同一权限码全局唯一。
- 不可变性：权限码创建后不可修改；本期权限目录固定，不引入废弃/停用机制。后续如需调整，新增权限码并迁移角色关联，旧码保留但不再授予新角色。
- 资源命名：使用单数英文名词，与后端模块保持一致。
- 动作命名：`read`、`create`、`update`、`delete` 为基础动作；业务动作使用 `publish`、`rollback`、`start`、`stop`、`test`、`enable`、`upload`、`retry`、`config`、`assign_role`、`assign_permission`。
- 权限码是前后端共同契约：后端装饰器、前端菜单/路由/按钮、数据库权限记录三处必须使用同一字符串。

### 4.4 权限目录（本期生效，共 52 个）

#### 4.4.1 系统管理（11 个）

| 权限码 | 名称 | 说明 |
|---|---|---|
| `user:read` | 查看用户 | 用户列表、详情、用户角色列表 |
| `user:create` | 创建用户 | 新建用户 |
| `user:delete` | 删除用户 | 删除用户 |
| `user:assign_role` | 分配用户角色 | 替换用户的角色集合 |
| `role:read` | 查看角色 | 角色列表、详情 |
| `role:create` | 创建角色 | 新建自定义角色 |
| `role:update` | 修改角色 | 修改角色名称、描述 |
| `role:delete` | 删除角色 | 删除自定义角色 |
| `role:assign_permission` | 分配角色权限 | 替换角色的权限集合 |
| `permission:read` | 查看权限 | 权限列表、详情 |
| `permission:update` | 修改权限元信息 | 仅允许修改名称、描述 |

> 权限目录由系统预置，与接口静态绑定。V2 移除权限新增/删除接口与页面入口；`permission:update` 仅允许修改名称和描述。这样可以避免产生“数据库里有权限、代码里没有对应校验”的孤儿权限。

#### 4.4.2 模型与供应商（9 个）

| 权限码 | 名称 | 说明 |
|---|---|---|
| `provider:read` | 查看供应商 | 供应商列表、详情 |
| `provider:create` | 创建供应商 | 新增模型供应商 |
| `provider:update` | 修改供应商 | 修改供应商配置 |
| `provider:delete` | 删除供应商 | 删除供应商 |
| `provider:test` | 测试供应商连接 | 连接测试 |
| `model:read` | 查看模型 | 模型列表、详情 |
| `model:create` | 添加模型 | 新增模型 |
| `model:update` | 修改模型 | 修改模型配置 |
| `model:delete` | 删除模型 | 删除模型 |

#### 4.4.3 Prompt 管理（6 个）

| 权限码 | 名称 | 说明 |
|---|---|---|
| `prompt:read` | 查看 Prompt | 列表、详情、版本列表 |
| `prompt:create` | 创建 Prompt | 新建 Prompt |
| `prompt:update` | 修改 Prompt | 修改内容、变量 |
| `prompt:delete` | 删除 Prompt | 删除 Prompt |
| `prompt:publish` | 发布 Prompt | 发布新版本 |
| `prompt:rollback` | 回滚 Prompt | 回滚到历史版本 |

#### 4.4.4 知识库（12 个）

| 权限码 | 名称 | 说明 |
|---|---|---|
| `knowledge:read` | 查看知识库 | 知识库列表、详情、文档列表 |
| `knowledge:create` | 创建知识库 | 新建知识库 |
| `knowledge:update` | 修改知识库 | 修改基本信息 |
| `knowledge:delete` | 删除知识库 | 删除知识库 |
| `knowledge:config` | 修改知识库配置 | 分段策略、检索策略 |
| `knowledge:test` | 知识库检索测试 | 检索命中测试 |
| `document:upload` | 上传文档 | 向知识库上传文档 |
| `document:delete` | 删除文档 | 删除知识库文档 |
| `document:retry` | 重试文档处理 | 重试失败文档 |
| `segment:read` | 查看分段 | 分段列表、按文档查看分段 |
| `segment:update` | 编辑分段 | 修改分段内容 |
| `segment:delete` | 删除分段 | 删除分段 |

#### 4.4.5 工具管理（6 个）

| 权限码 | 名称 | 说明 |
|---|---|---|
| `tool:read` | 查看工具 | 工具列表、详情 |
| `tool:create` | 注册工具 | 新建工具 |
| `tool:update` | 修改工具 | 修改工具配置 |
| `tool:delete` | 删除工具 | 删除工具 |
| `tool:test` | 测试工具 | 调用工具测试 |
| `tool:enable` | 启用/禁用工具 | 启用或禁用工具 |

#### 4.4.6 Agent 管理（8 个）

| 权限码 | 名称 | 说明 |
|---|---|---|
| `agent:read` | 查看 Agent | 列表、详情、版本列表 |
| `agent:create` | 创建 Agent | 新建 Agent |
| `agent:update` | 修改 Agent | 修改配置 |
| `agent:delete` | 删除 Agent | 删除 Agent |
| `agent:start` | 启动 Agent | 启动运行 |
| `agent:stop` | 停止 Agent | 停止运行 |
| `agent:publish` | 发布 Agent | 发布版本 |
| `agent:rollback` | 回滚 Agent | 回滚版本 |

### 4.5 预留权限（本期不参与后端鉴权，共 8 个）

以下权限码用于前端页面和菜单的显隐，对应模块的后端接口尚未实现；前端是否使用 Mock 取决于 `VITE_USE_MOCK` 配置。本期只预留权限码，不保证这些模块在真实模式下可用。

| 权限码 | 名称 | 状态 |
|---|---|---|
| `model:test` | 测试模型 | 预留，前端页面暂按 `model:read` 放行 |
| `agent:test` | 测试 Agent | 预留，前端页面暂按 `agent:read` 放行 |
| `conversation:read` | 查看对话日志 | 预留，后端接口未实现 |
| `analytics:read` | 查看数据统计 | 预留，后端接口未实现 |
| `apikey:read` | 查看 API 密钥 | 预留，后端接口未实现 |
| `audit:read` | 查看审计日志 | 预留，后端接口未实现 |
| `alert:read` | 查看告警规则 | 预留，后端接口未实现 |
| `settings:read` | 查看系统配置 | 预留，后端接口未实现 |

> 重要说明：预留权限只控制前端可见性，**不构成安全边界**。这些模块的后端接口落地时，必须补齐对应的后端权限校验。

### 4.6 内置角色权限矩阵

图例：`全部` = 该资源下所有权限码；`只读` = 该资源下所有 `:read` 权限；`—` = 无权限。

| 资源 / 权限组 | admin | operator | viewer |
|---|---|---|---|
| 用户管理（user:*） | 全部 | — | — |
| 角色管理（role:*） | 全部 | — | — |
| 权限管理（permission:*） | 全部 | — | — |
| 供应商（provider:*） | 全部 | 只读 | 只读 |
| 模型（model:*） | 全部 | 只读 | 只读 |
| Prompt（prompt:*） | 全部 | 全部 | 只读 |
| 知识库（knowledge:*） | 全部 | 全部 | 只读 |
| 文档（document:*） | 全部 | 全部 | — |
| 分段（segment:*） | 全部 | 全部 | 只读 |
| 工具（tool:*） | 全部 | 全部 | 只读 |
| Agent（agent:*） | 全部 | 全部 | 只读 |
| 对话日志（conversation:read） | ✅ | ✅ | ✅ |
| 数据统计（analytics:read） | ✅ | ✅ | ✅ |
| API 密钥 / 审计 / 告警 / 系统配置 | ✅ | — | — |

补充规则：

- `admin` 角色的权限由系统维护，始终等于“全部生效权限 + 全部预留权限”，不允许在界面上裁剪。
- `operator` 与 `viewer` 的默认矩阵如上；超级管理员可以在此基础上调整（系统角色权限可编辑，但不可删除角色、不可改 code）。
- `model:test`、`agent:test` 本期不授予 `operator`/`viewer`；对应前端页面暂按 `model:read` / `agent:read` 放行，后端接口落地后再切换为预留权限码。
- 自定义角色可以从 52 个生效权限 + 8 个预留权限中任意组合；授予时受“不可越权授予”规则约束（见 5.7），并须满足 4.9 的读依赖规则。

### 4.7 数据模型增量

不新增表，只在现有表上增加字段：

| 表 | 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|---|
| `roles` | `is_system` | Boolean | `false` | 是否系统内置角色；系统角色不可删除，code 不可改 |
| `permissions` | `module` | String(50) | 由 code 前缀派生 | 权限所属模块，用于分组展示与筛选 |
| `permissions` | `is_system` | Boolean | `true` | 是否系统预置权限；本期全部为 `true`；权限删除接口本期移除 |

保持不变：

- `users.is_superuser`、`users.is_active` 继续使用。
- `user_roles`、`role_permissions` 关联表结构不变。
- 不增加 `data_scope`、`tenant_id`、`org_id` 等字段。

### 4.8 治理规则

| 场景 | 规则 | 违反时行为 |
|---|---|---|
| 删除系统角色 | 禁止 | HTTP 403 + code 403，“系统内置角色不可删除” |
| 修改 admin 角色权限 | 禁止 | HTTP 403 + code 403，“超级管理员角色权限不可修改” |
| 非超管修改 operator / viewer | 禁止 | HTTP 403 + code 403，“仅超级管理员可修改系统角色” |
| 删除被用户引用的自定义角色 | 禁止 | HTTP 200 + code 409，“该角色已分配给 N 个用户，请先解除关联” |
| 修改角色 code | 禁止 | HTTP 200 + code 400，“角色编码不可修改” |
| 修改权限 code | 禁止 | HTTP 200 + code 400，“权限编码不可修改” |
| 创建用户未选择角色 | 禁止 | HTTP 200 + code 400，“新建用户必须至少选择一个角色” |
| 分配角色时传入空列表 | 禁止 | HTTP 200 + code 400，“用户至少需要保留一个角色” |
| 删除自己 | 禁止 | HTTP 403 + code 403，“不能删除当前登录用户” |
| 删除最后一个活跃超管 | 禁止 | HTTP 403 + code 403，“系统必须保留至少一个超级管理员” |
| 移除自己的最后一个角色 | 禁止 | HTTP 403 + code 403，“不能移除自己的最后一个角色” |
| 非超管授予 admin 角色 | 禁止 | HTTP 403 + code 403，“仅超级管理员可授予 admin 角色” |
| 非超管授予自己没有的权限 | 禁止 | HTTP 403 + code 403，“不能授予超出自身权限范围的权限” |
| 非超管管理系统角色 | 禁止 | HTTP 403 + code 403，“仅超级管理员可管理系统角色” |
| 自定义角色写权限缺少依赖的 read 权限 | 禁止 | HTTP 200 + code 400，“写权限必须同时授予对应资源的 read 权限” |

> “活跃超管”定义：`is_superuser=true` 且 `is_active=true`。

> 响应约定：401/403 使用 HTTP 状态码 + 响应体 code 双标识；400/409 属于业务规则错误，沿用现有 HTTP 200 + 响应体 code 的契约。同时命中多条规则时，403 优先。
>
> 不可变字段约定：现有 `RoleUpdate`、`PermissionUpdate` 不包含 `code` 字段，Pydantic 默认会静默忽略额外字段。V2 必须显式拒绝 `code` 字段（配置额外字段拒绝或手工校验），否则“修改 code 返回 400”无法实现。

### 4.9 自定义角色权限依赖

为保证自定义角色在前端可用，授予写权限时必须同时授予对应的读取权限。后端在保存角色权限时校验，缺失返回 HTTP 200 + code 400。

| 写权限 | 必须同时授予 |
|---|---|
| `user:create`、`user:delete`、`user:assign_role` | `user:read`；其中 `user:create`、`user:assign_role` 还需 `role:read`（角色选择器） |
| `role:create`、`role:update`、`role:delete` | `role:read` |
| `role:assign_permission` | `role:read` + `permission:read`（权限选择器） |
| `permission:update` | `permission:read` |
| `agent:create`、`agent:update`、`agent:delete`、`agent:start`、`agent:stop`、`agent:publish`、`agent:rollback` | `agent:read` |
| `prompt:create`、`prompt:update`、`prompt:delete`、`prompt:publish`、`prompt:rollback` | `prompt:read` |
| `knowledge:create`、`knowledge:update`、`knowledge:delete`、`knowledge:config`、`knowledge:test` | `knowledge:read` |
| `document:upload`、`document:delete`、`document:retry` | `knowledge:read` |
| `segment:update`、`segment:delete` | `segment:read` |
| `tool:create`、`tool:update`、`tool:delete`、`tool:test`、`tool:enable` | `tool:read` |
| `provider:create`、`provider:update`、`provider:delete`、`provider:test` | `provider:read` |
| `model:create`、`model:update`、`model:delete` | `model:read` |

> 内置角色已满足上述依赖。自定义角色缺少依赖时，对应页面无法加载选择器数据，因此必须在授权时拦截，而不是等用户进入页面后才发现。

---

## 5. 后端鉴权需求

### 5.1 公开接口白名单

以下接口不要求登录，也不要求权限：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 健康检查 |
| GET | `/api/v1/captcha` | 获取验证码 |
| POST | `/api/v1/captcha` | 校验验证码 |
| POST | `/api/v1/auth/login` | 登录 |

说明：

- CORS 预检 `OPTIONS` 由中间件处理，不计入业务接口。
- Swagger `/docs`、`/openapi.json` 属于框架能力，生产环境应关闭或加保护；本期不纳入业务鉴权范围，但需在部署说明中标注。
- 除上述白名单外，**所有接口必须登录**；其中 70 个业务接口还必须做权限校验（全部声明权限码）。

### 5.2 双层校验要求

每个受保护接口必须同时满足：

1. **登录校验**：从 `Authorization: Bearer <token>` 解析用户；token 无效、过期、用户不存在、用户被禁用 → 401。
2. **权限校验**：当前用户有效权限集合包含接口声明的权限码，或用户 `is_superuser=true` → 通过；否则 403。

实现约束（需求级）：

- 必须提供统一的权限依赖/装饰器，禁止每个接口各写一套判断。
- 70 个接口必须显式声明所需权限码；不允许“忘记加校验”的接口存在。
- 仅登录、无需业务权限的接口只有两个：`GET /users/me`、`GET /auth/me`。
- 权限码必须来自第 4.4 / 4.5 节目录；代码中不得出现目录外的权限码。
- 前端隐藏按钮不能替代后端校验。

### 5.3 接口与权限映射总表

以下 70 个接口必须按表校验。路径省略统一前缀 `/api/v1`。

#### 5.3.1 用户（7 个）

| 权限码 | 接口 |
|---|---|
| `user:read` | `GET /users`、`GET /users/search`、`GET /users/{user_id}`、`GET /users/{user_id}/roles` |
| `user:create` | `POST /users` |
| `user:delete` | `DELETE /users/{user_id}` |
| `user:assign_role` | `PUT /users/{user_id}/roles` |

#### 5.3.2 角色（7 个）

| 权限码 | 接口 |
|---|---|
| `role:read` | `GET /roles/`、`GET /roles/search`、`GET /roles/{role_id}` |
| `role:create` | `POST /roles` |
| `role:update` | `PUT /roles/{role_id}` |
| `role:delete` | `DELETE /roles/{role_id}` |
| `role:assign_permission` | `PUT /roles/{role_id}/permissions` |

#### 5.3.3 权限（4 个）

| 权限码 | 接口 |
|---|---|
| `permission:read` | `GET /permissions/`、`GET /permissions/search`、`GET /permissions/{permission_id}` |
| `permission:update` | `PUT /permissions/{permission_id}` |

> 权限新增/删除接口（`POST /permissions`、`DELETE /permissions/{permission_id}`）本期移除。权限目录由系统预置，避免出现无法绑定接口的孤儿权限。

#### 5.3.4 供应商（6 个）

| 权限码 | 接口 |
|---|---|
| `provider:read` | `GET /providers`、`GET /providers/{provider_id}` |
| `provider:create` | `POST /providers` |
| `provider:update` | `PUT /providers/{provider_id}` |
| `provider:delete` | `DELETE /providers/{provider_id}` |
| `provider:test` | `POST /providers/{provider_id}/test` |

#### 5.3.5 模型（5 个）

| 权限码 | 接口 |
|---|---|
| `model:read` | `GET /models`、`GET /models/{model_id}` |
| `model:create` | `POST /models` |
| `model:update` | `PUT /models/{model_id}` |
| `model:delete` | `DELETE /models/{model_id}` |

#### 5.3.6 Prompt（8 个）

| 权限码 | 接口 |
|---|---|
| `prompt:read` | `GET /prompts`、`GET /prompts/{prompt_id}`、`GET /prompts/{prompt_id}/versions` |
| `prompt:create` | `POST /prompts` |
| `prompt:update` | `PUT /prompts/{prompt_id}` |
| `prompt:delete` | `DELETE /prompts/{prompt_id}` |
| `prompt:publish` | `POST /prompts/{prompt_id}/publish` |
| `prompt:rollback` | `POST /prompts/{prompt_id}/rollback` |

#### 5.3.7 知识库（15 个）

| 权限码 | 接口 |
|---|---|
| `knowledge:read` | `GET /knowledge-bases`、`GET /knowledge-bases/{kb_id}`、`GET /knowledge-bases/{kb_id}/documents` |
| `knowledge:create` | `POST /knowledge-bases` |
| `knowledge:update` | `PUT /knowledge-bases/{kb_id}` |
| `knowledge:delete` | `DELETE /knowledge-bases/{kb_id}` |
| `knowledge:config` | `PUT /knowledge-bases/{kb_id}/config` |
| `knowledge:test` | `POST /knowledge-bases/{kb_id}/retrieval-test` |
| `document:upload` | `POST /knowledge-bases/{kb_id}/documents` |
| `document:delete` | `DELETE /knowledge-bases/{kb_id}/documents/{doc_id}` |
| `document:retry` | `POST /knowledge-bases/{kb_id}/documents/{doc_id}/retry` |
| `segment:read` | `GET /knowledge-bases/{kb_id}/segments`、`GET /knowledge-bases/{kb_id}/documents/{doc_id}/segments` |
| `segment:update` | `PUT /knowledge-bases/{kb_id}/segments/{seg_id}` |
| `segment:delete` | `DELETE /knowledge-bases/{kb_id}/segments/{seg_id}` |

#### 5.3.8 工具（8 个）

| 权限码 | 接口 |
|---|---|
| `tool:read` | `GET /tools`、`GET /tools/{tool_id}` |
| `tool:create` | `POST /tools` |
| `tool:update` | `PUT /tools/{tool_id}` |
| `tool:delete` | `DELETE /tools/{tool_id}` |
| `tool:test` | `POST /tools/{tool_id}/test` |
| `tool:enable` | `POST /tools/{tool_id}/enable`、`POST /tools/{tool_id}/disable` |

#### 5.3.9 Agent（10 个）

| 权限码 | 接口 |
|---|---|
| `agent:read` | `GET /agents`、`GET /agents/{agent_id}`、`GET /agents/{agent_id}/versions` |
| `agent:create` | `POST /agents` |
| `agent:update` | `PUT /agents/{agent_id}` |
| `agent:delete` | `DELETE /agents/{agent_id}` |
| `agent:start` | `POST /agents/{agent_id}/start` |
| `agent:stop` | `POST /agents/{agent_id}/stop` |
| `agent:publish` | `POST /agents/{agent_id}/publish` |
| `agent:rollback` | `POST /agents/{agent_id}/rollback` |

#### 5.3.10 仅登录接口（2 个）

| 接口 | 说明 |
|---|---|
| `GET /users/me` | 获取当前登录用户基本信息；保留兼容 |
| `GET /auth/me` | 新增；获取当前用户 + 角色 + 权限集合 |

> 覆盖率核对：V1 现有 76 个路由接口，移除权限新增/删除 2 个后为 74 个；其中公开 3 个、仅登录 1 个（`/users/me`）、需权限 70 个。V2 新增 `/auth/me` 后共 75 个接口：公开 3 个、仅登录 2 个、需权限 70 个，全部声明权限码。计数不含应用级 `GET /health`。

### 5.4 登录与当前身份

#### 5.4.1 登录响应扩展

`POST /api/v1/auth/login` 在现有 `access_token`、`token_type` 基础上，必须返回以下身份信息：

| 字段 | 类型 | 说明 |
|---|---|---|
| `access_token` | string | JWT token，保持不变 |
| `token_type` | string | 固定 `bearer` |
| `user` | object | `id`、`username`、`email`、`is_superuser`、`is_active` |
| `roles` | array | 元素含 `id`、`code`、`name` |
| `permissions` | string[] | 去重后的权限码列表，按字典序排序 |

规则：

- `permissions` 必须包含用户所有角色的权限并集。
- `is_superuser=true` 时，`permissions` 仍返回目录中的全部权限码（52 个生效 + 8 个预留），便于前端统一渲染；后端校验仍以超管绕过为准。
- 不得在 token 中写入权限码或角色列表，token 只保留用户标识信息。
- 登录失败（验证码错误、用户不存在、密码错误、账号禁用）仍按现有业务错误码返回，不改变登录表单的错误提示方式。

#### 5.4.2 `/auth/me`

新增 `GET /api/v1/auth/me`，要求登录，不要求业务权限。返回：

| 字段 | 类型 | 说明 |
|---|---|---|
| `user` | object | 同 5.4.1 的 `user` 字段 |
| `roles` | array | 同 5.4.1 的 `roles` |
| `permissions` | string[] | 同 5.4.1 的 `permissions` |

用途：

- 前端页面刷新后恢复身份与权限。
- 前端收到 403 后重新拉取身份，修正过期菜单。
- 多标签页/长时间停留后手动或自动刷新身份。

#### 5.4.3 `/users/me` 兼容

- `GET /users/me` 保留，继续返回基础用户信息，避免破坏现有调用。
- 前端新代码统一使用 `/auth/me` 作为身份来源。
- 后续版本可将 `/users/me` 标记为废弃，但本期不移除。

#### 5.4.4 请求 / 响应 Schema 增量

| Schema | 增量 | 说明 |
|---|---|---|
| `UserCreate` | 新增 `role_ids: list[int]`，必填，至少 1 个 | 创建用户与角色绑定在同一事务内完成；空列表返回 HTTP 200 + code 400 |
| `UserRead` | 新增 `roles: list[RoleBrief]`（或新增列表专用 `UserListItemRead`） | `/users`、`/users/search` 必须返回角色；登录/`auth/me` 的 `user` 对象使用轻量 `UserIdentity`，不重复携带 roles；预加载避免 N+1 |
| `RoleRead` | 新增 `is_system: bool` | 前端识别系统角色，禁止硬编码 `admin`/`operator`/`viewer` |
| `PermissionRead` | 新增 `module: str`、`is_system: bool` | 前端按模块分组；本期所有权限 `is_system=true` |
| `RoleUpdate` / `PermissionUpdate` | 显式拒绝 `code` 字段 | 不能静默忽略；修改 code 返回 HTTP 200 + code 400 |
| `LoginResponse` | 新增 `user`、`roles`、`permissions` | 见 5.4.1 |
| `MeResponse` | 返回 `user`、`roles`、`permissions` | 见 5.4.2 |

补充规则：

- `POST /users` 仅要求 `user:create`；其中的 `role_ids` 仍受 5.7 防越权规则约束（非超管只能授予自身权限子集，只有超管能授予 admin 角色）。
- 用户列表返回角色必须使用预加载，禁止为每个用户单独查询。
- 前端 `BackendUser`、`createUser` 类型与请求体同步增加 `roles` / `role_ids`。

### 5.5 错误码与 HTTP 状态

| 场景 | HTTP 状态 | 响应体 code | 前端行为 |
|---|---|---|---|
| 未携带 token / token 无效 / token 过期 | 401 | 401 | 清除本地 token 与身份，跳转登录页，记录回跳地址 |
| 用户不存在 | 401 | 401 | 同上 |
| 用户被禁用 | 401 | 401 | 同上 |
| 已登录但缺少权限 | 403 | 403 | 不退出登录；显示 403 页面或“无权限执行此操作”提示，并刷新身份 |
| 登录表单校验失败（验证码/密码等） | 200 | 现有业务码（10001-10004） | 在登录页展示错误，不跳转 |
| 业务规则不满足（无角色创建用户、修改不可变 code、删除被引用角色等） | 200 | 400 / 409 | 展示业务错误消息，不退出登录 |
| 未捕获异常 | 500 | 500 | 通用错误提示 |

关键要求：

- **401 与 403 必须同时体现在 HTTP 状态码和响应体 `code` 上**，前端不得只依赖其中一种。
- 现有 `BizException` 统一返回 HTTP 200 的行为，需要为认证/权限异常单独处理；其他业务异常保持 HTTP 200 + 业务码，避免大范围破坏现有前端逻辑。
- 不得把“无权限”返回成 401，否则前端会错误地退出登录。
- 不得把 403 返回成 200 + 普通业务码，否则前端无法区分“业务失败”和“权限不足”。

### 5.6 权限实时性与性能

| 要求 | 说明 |
|---|---|
| 实时读取 | 每次请求从数据库读取用户角色与权限，权限变更下一次请求生效 |
| 不写进 token | token 只存用户 id、username、email，避免权限过期 |
| 预加载 | 查询用户时使用 `selectin`/`selectinload` 预加载 roles 与 permissions，避免 N+1 |
| 无缓存（本期） | 本期不引入 Redis 权限缓存；以正确性优先 |
| 后续优化 | 权限点增多后可引入 Redis 缓存，key 按用户维度，角色/权限/用户角色变更时失效 |
| 失效场景 | 角色删除、角色权限变更、用户角色变更、用户禁用，下一次请求立即体现 |

### 5.7 防越权规则

| 规则 | 说明 |
|---|---|
| 系统角色只能超管管理 | 非超管即使拥有 `role:update` / `role:assign_permission`，也不能修改 `admin`、`operator`、`viewer` |
| 只有超管能授予 admin 角色 | 非超管调用 `PUT /users/{id}/roles` 时传入 admin 角色 id，直接 403 |
| 授予权限必须是自身子集 | 非超管给自定义角色分配权限时，只能分配自己有效权限集合内的权限；超出即 403 |
| 授予角色必须是自身子集 | 非超管给用户分配角色时，角色权限集合必须是自身权限集合的子集；超出即 403 |
| 创建用户时的角色授予 | `POST /users` 的 `role_ids` 与 `PUT /users/{id}/roles` 受同样的子集/超管规则约束；持有 `user:create` 即可创建带角色的用户，不额外要求 `user:assign_role` |
| 不能提权自己 | 用户不能通过给自己分配角色/权限获得超出当前有效权限的权限 |
| 不能删除自己 | 删除自己一律 403。本期不提供用户禁用接口；如后续提供，禁用自己同样一律 403 |
| 不能移除最后一个超管 | 删除、取消超管身份时，若系统中没有其他活跃超管，一律 403。后续提供禁用接口时同样适用 |

> 说明：超管不受上述“子集”限制，但系统角色保护、最后一个超管保护对超管同样生效（防止自锁）。

### 5.8 审计日志

本期不新增审计数据表，但以下操作必须写入结构化日志（loguru）：

| 事件 | 必填字段 |
|---|---|
| 登录成功 / 失败 | 用户名、用户 id（成功时）、IP、User-Agent、结果、失败原因 |
| 创建用户 | 操作人 id、目标用户 id、用户名、角色 id 列表 |
| 删除用户 | 操作人 id、目标用户 id、用户名 |
| 分配用户角色 | 操作人 id、目标用户 id、变更前角色、变更后角色 |
| 创建/修改/删除角色 | 操作人 id、角色 id、变更前后字段 |
| 分配角色权限 | 操作人 id、角色 id、变更前权限码、变更后权限码 |
| 修改权限元信息 | 操作人 id、权限 id、变更前后名称/描述 |
| 越权尝试 | 操作人 id、请求路径、所需权限、实际权限、IP |

约束：

- 不得记录密码、token、验证码明文。
- 现有代码中的 token 明文输出必须移除，包括 [deps.py:22](../../src/core/deps.py#L22)、[deps.py:26](../../src/core/deps.py#L26) 的 `print` 和 [auth/service.py:49](../../src/modules/auth/service.py#L49) 的 `logger.info`。
- 日志保留策略沿用现有日志配置。
- 完整审计查询页面与审计表列入后续版本；本期前端「审计日志」页面仍为 Mock，权限码 `audit:read` 仅控制菜单可见性。

---

## 6. 前端权限需求

### 6.1 身份状态管理

| 要求 | 说明 |
|---|---|
| 登录即存身份 | 登录成功后，将 `user`、`roles`、`permissions` 存入全局认证状态 |
| 刷新恢复 | 页面刷新后调用 `GET /auth/me` 恢复身份；恢复期间显示加载态，不渲染业务菜单 |
| 权限判断 | 提供统一的 `hasPermission(code)`、`hasAnyPermission(codes)`、`hasAllPermissions(codes)` |
| 状态方案 | 使用 React Context 或现有轻量状态方案承载认证状态，不强制引入新的状态管理库 |
| 禁止角色名判断 | 页面不得使用 `role === 'admin'` 之类的判断；一律使用权限码 |
| 退出清理 | 退出登录时清除 token、身份、权限，跳转登录页 |
| Mock 模式 | `VITE_USE_MOCK=true` 时返回 Mock 身份（默认 admin 全部权限），保证 UI 开发可用；安全验收必须使用 `VITE_USE_MOCK=false` |

### 6.2 路由守卫与 403

| 场景 | 行为 |
|---|---|
| 未登录访问受保护路由 | 重定向 `/login`，记录原始地址；登录成功后回跳 |
| 已登录但无路由所需权限 | 渲染 403 页面，不退出登录，不清 token |
| 已登录但身份加载中 | 显示全屏加载态，避免先闪现菜单再消失 |
| token 过期 / 401 | 清 token 与身份，跳转登录页 |
| 接口返回 403 | 不退出登录；显示“无权限执行此操作”；触发一次身份刷新，修正菜单/按钮 |
| 403 页面 | 显示当前页面名称、缺失权限提示、“返回工作台”按钮；不提供退出登录按钮 |

新增路由：`/403`，位于主布局内，仅登录可访问。

### 6.3 菜单过滤

侧边栏菜单项必须声明所需权限，渲染时按权限过滤：

| 菜单 | 所需权限 |
|---|---|
| 工作台 | 仅登录 |
| Agent 管理 | `agent:read` |
| 模型管理 | `model:read` |
| Prompt 管理 | `prompt:read` |
| 知识库 | `knowledge:read` |
| 工具管理 | `tool:read` |
| 对话日志 | `conversation:read`（预留） |
| 数据统计 | `analytics:read`（预留） |
| 系统管理（分组） | 以下任一：`user:read`、`role:read`、`permission:read`、`apikey:read`、`audit:read`、`alert:read`、`settings:read` |
| └ 用户管理 | `user:read` |
| └ 角色管理 | `role:read` |
| └ 权限管理 | `permission:read` |
| └ API 密钥 | `apikey:read`（预留） |
| └ 审计日志 | `audit:read`（预留） |
| └ 告警规则 | `alert:read`（预留） |
| └ 系统配置 | `settings:read`（预留） |

规则：

- 子菜单全部无权限时，「系统管理」分组整体隐藏。
- 菜单过滤只影响可见性，不替代路由守卫和后端校验。
- 菜单可见性按该菜单落地页所需权限判断；自定义角色如需访问子资源页面，应同时授予父级 `read` 权限（例如 `segment:read` 需搭配 `knowledge:read`，`provider:read` 需搭配 `model:read`）。
- 工作台对所有已登录用户可见，作为默认落地页。工作台的数据接口（如 `/dashboard/*`）不在本期范围；若现有接口尚未实现，前端应显示空态/占位，不因权限问题阻断登录。

### 6.4 按钮级控制

无权限的操作按钮**不渲染**（不是仅禁用），避免用户误以为可以操作。关键映射如下：

| 页面 | 操作 | 所需权限 |
|---|---|---|
| Agent 列表/详情 | 新建 | `agent:create` |
| Agent 列表/详情 | 编辑 | `agent:update` |
| Agent 列表/详情 | 删除 | `agent:delete` |
| Agent 列表/详情 | 启动 | `agent:start` |
| Agent 列表/详情 | 停止 | `agent:stop` |
| Agent 列表/详情 | 发布 | `agent:publish` |
| Agent 版本页 | 回滚 | `agent:rollback` |
| 模型列表 | 新增模型 | `model:create` |
| 模型列表 | 编辑 | `model:update` |
| 模型列表 | 删除 | `model:delete` |
| 供应商页 | 新增/编辑/删除/测试 | `provider:create` / `provider:update` / `provider:delete` / `provider:test` |
| Prompt 列表/编辑 | 新建 | `prompt:create` |
| Prompt 列表/编辑 | 保存/编辑 | `prompt:update` |
| Prompt 列表/编辑 | 删除 | `prompt:delete` |
| Prompt 版本页 | 发布 | `prompt:publish` |
| Prompt 版本页 | 回滚 | `prompt:rollback` |
| 知识库列表/详情 | 新建 | `knowledge:create` |
| 知识库详情 | 编辑基本信息 | `knowledge:update` |
| 知识库详情 | 删除 | `knowledge:delete` |
| 知识库详情 | 上传文档 | `document:upload` |
| 知识库详情 | 进入分段管理页 | `segment:read` |
| 知识库详情 | 进入检索测试页 | `knowledge:test` |
| 知识库文档 | 删除文档 | `document:delete` |
| 知识库文档 | 重试处理 | `document:retry` |
| 知识库配置 | 保存配置 | `knowledge:config` |
| 知识库分段 | 编辑分段 | `segment:update` |
| 知识库分段 | 删除分段 | `segment:delete` |
| 知识库测试 | 执行检索测试 | `knowledge:test` |
| 工具列表/详情 | 注册工具 | `tool:create` |
| 工具列表/详情 | 编辑 | `tool:update` |
| 工具列表/详情 | 删除 | `tool:delete` |
| 工具列表/详情 | 测试 | `tool:test` |
| 工具列表/详情 | 启用/禁用 | `tool:enable` |
| 用户管理 | 新建用户 | `user:create` |
| 用户管理 | 删除用户 | `user:delete` |
| 用户管理 | 分配角色 | `user:assign_role` |
| 角色管理 | 新建角色 | `role:create` |
| 角色管理 | 编辑角色 | `role:update` |
| 角色管理 | 删除角色 | `role:delete` |
| 角色管理 | 分配权限 | `role:assign_permission` |
| 权限管理 | 编辑名称/描述 | `permission:update` |

### 6.5 页面改造清单

| 页面 / 文件 | 改造要求 |
|---|---|
| `app/src/layouts/DashboardLayout.tsx` | 用户姓名、邮箱、头像从认证状态读取；菜单按权限过滤；系统管理分组按子项权限显隐 |
| `app/src/components/AuthGuard.tsx` | 增加身份加载态；保留未登录跳转；新增路由级权限守卫能力 |
| `app/src/App.tsx` | 为每个路由声明所需权限；新增 `/403` 路由 |
| `app/src/services/api/client.ts` | 明确区分 HTTP 401 与 403；401 清 token 跳登录；403 抛专用错误，不退出登录 |
| `app/src/services/auth.ts` / `api/auth.ts` | 登录后保存身份；新增 `getMe()`；退出清理身份；Mock 身份含全部权限 |
| `app/src/pages/Login.tsx` | 登录成功后回跳原始地址；登录响应保存身份 |
| `app/src/pages/system/Users.tsx` | 创建用户表单增加“角色”必选多选；列表展示角色；新增分配角色操作；自己不可删除；删除按钮按 `user:delete` 显隐 |
| `app/src/pages/system/Roles.tsx` | 展示“系统角色”标识；系统角色删除按钮禁用；admin 角色权限只读；分配权限按模块分组；提示越权授予会被拒绝 |
| `app/src/pages/system/Permissions.tsx` | 改为只读权限目录：保留列表、搜索、编辑名称/描述；移除新增/删除入口；增加模块筛选 |
| 所有业务页面 | 按 6.4 表格隐藏无权限按钮；捕获 403 并提示；不硬编码角色名 |
| 新增 `app/src/pages/Forbidden.tsx` | 403 页面：页面名称、缺失权限、返回工作台 |
| 新增 `app/src/components/PermissionGuard.tsx` | 路由级权限守卫组件（需求名称可调整） |

### 6.6 路由与权限映射

| 路由 | 页面 | 所需权限 |
|---|---|---|
| `/` | 工作台 | 仅登录 |
| `/profile` | 个人资料 | 仅登录 |
| `/settings` | 账户设置 | 仅登录 |
| `/403` | 无权限 | 仅登录 |
| `/agents` | Agent 列表 | `agent:read` |
| `/agents/create` | 新建 Agent | `agent:create` |
| `/agents/:id` | Agent 详情 | `agent:read` |
| `/agents/:id/edit` | 编辑 Agent | `agent:update` |
| `/agents/:id/test` | Agent 测试 | `agent:read`（预留 `agent:test` 后续启用） |
| `/agents/:id/versions` | Agent 版本 | `agent:read` |
| `/agents/:id/monitor` | Agent 监控 | `agent:read` |
| `/models` | 模型列表 | `model:read` |
| `/models/create` | 新增模型 | `model:create` |
| `/models/:id/edit` | 编辑模型 | `model:update` |
| `/models/:id/test` | 模型测试 | `model:read`（预留 `model:test` 后续启用） |
| `/models/providers` | 供应商管理 | `provider:read` |
| `/prompts` | Prompt 列表 | `prompt:read` |
| `/prompts/create` | 新建 Prompt | `prompt:create` |
| `/prompts/:id/edit` | 编辑 Prompt | `prompt:update` |
| `/prompts/:id/versions` | Prompt 版本 | `prompt:read` |
| `/knowledge` | 知识库列表 | `knowledge:read` |
| `/knowledge/create` | 新建知识库 | `knowledge:create` |
| `/knowledge/:id` | 知识库详情 | `knowledge:read` |
| `/knowledge/:id/documents` | 文档管理 | `knowledge:read` |
| `/knowledge/:id/segments` | 分段管理 | `segment:read` |
| `/knowledge/:id/test` | 检索测试 | `knowledge:test` |
| `/tools` | 工具列表 | `tool:read` |
| `/tools/create` | 注册工具 | `tool:create` |
| `/tools/:id` | 工具详情 | `tool:read` |
| `/conversations` | 对话日志 | `conversation:read`（预留） |
| `/conversations/:id` | 对话详情 | `conversation:read`（预留） |
| `/analytics` | 用量统计 | `analytics:read`（预留） |
| `/analytics/costs` | 费用分析 | `analytics:read`（预留） |
| `/analytics/evaluation` | 效果评估 | `analytics:read`（预留） |
| `/system/users` | 用户管理 | `user:read` |
| `/system/roles` | 角色管理 | `role:read` |
| `/system/permissions` | 权限管理 | `permission:read` |
| `/system/api-keys` | API 密钥 | `apikey:read`（预留） |
| `/system/audit` | 审计日志 | `audit:read`（预留） |
| `/system/alerts` | 告警规则 | `alert:read`（预留） |
| `/system/settings` | 系统配置 | `settings:read`（预留） |

### 6.7 Mock 模式要求

- `VITE_USE_MOCK=true` 仍可用于纯前端开发，Mock 登录默认返回 admin 身份与全部权限。
- Mock 模式下的权限判断必须走同一套 `hasPermission`，不得另写一套逻辑。
- Mock 模式不得用于安全验收；验收必须连接真实后端（`VITE_USE_MOCK=false`）。
- Mock 角色与权限数据必须使用第 4.4/4.5 节的 60 个权限码；禁止使用 `*`、`agent:write`、`knowledge:write` 等目录外码。
- Mock 的“无权限”场景可通过切换 Mock 身份或临时修改 Mock 权限集合验证。

---

## 7. 数据迁移与初始化

### 7.1 数据库变更

| 变更 | 说明 |
|---|---|
| `roles.is_system` | 新增 Boolean 非空字段，默认 `false`；系统角色为 `true` |
| `permissions.module` | 新增 String(50) 非空字段；按 code 前缀回填（user/role/permission/provider/model/prompt/knowledge/document/segment/tool/agent） |
| `permissions.is_system` | 新增 Boolean 非空字段，默认 `true`；本期所有权限均为系统预置，该字段为后续自定义权限预留 |
| 索引 | 建议为 `permissions.module` 增加普通索引，便于分组查询；`roles.is_system` 可选 |

### 7.2 预置数据同步

必须提供幂等的预置数据同步能力，满足：

1. 按 `code` 幂等 upsert 系统权限；已存在则更新名称、模块、描述，不重复插入。运行时权限目录以代码常量（52 个生效 + 8 个预留）为唯一事实来源，数据库记录必须与常量一致。
2. 按 `code` 幂等 upsert 系统角色；已存在则更新名称、描述、`is_system=true`。
3. `admin` 角色每次同步确保拥有全部 60 个目录权限，并移除目录外的权限关联。
4. `operator`、`viewer` 首次创建时写入默认矩阵；已存在时，先判断其权限集合是否等于已知 V1 默认值（或为空）：是则一次性升级为 V2 默认矩阵（仅迁移版本执行一次），否则视为管理员手工调整，保留不覆盖。
5. 新增系统权限时，只自动授予 `admin`；`operator`/`viewer` 是否需要新增权限，由超级管理员确认。
6. 同步过程必须在事务中完成；失败时回滚。
7. 同步可重复执行，结果一致。

### 7.3 历史数据迁移

现有种子数据中的通配权限需要迁移：

| 旧权限码 | 迁移目标 |
|---|---|
| `user:list` | `user:read` |
| `role:list` | `role:read` |
| `permission:list` | `permission:read` |
| `role:assign` | `role:assign_permission` |
| `agent:*` | 全部 `agent:*` 权限码 |
| `model:*` | 全部 `model:*` 权限码 |
| `prompt:*` | 全部 `prompt:*` 权限码 |
| `knowledge:*` | 全部 `knowledge:*`、`document:*`、`segment:*` 权限码 |
| `tool:*` | 全部 `tool:*` 权限码 |
| `user:update` | 删除（V2 无绑定接口；同时删除 `role_permissions` 关联） |

迁移规则：

1. 先创建/同步 V2 的 52 个生效权限码与 8 个预留权限码；删除所有不在目录中的权限记录（含 `user:update`）及其角色关联。
2. 按表 7-1 迁移 V1 权限码与角色关联，保留原角色对资源的访问范围，不扩大、不缩小。
3. 一次性升级 `operator`：若迁移前其权限集合恰为 V1 默认的 `user:list`、`role:list`、`permission:list`，替换为 V2 operator 矩阵；否则视为手工调整，保留。
4. 创建 `viewer` 角色并写入 V2 viewer 默认矩阵。
5. 确保 `admin` 角色拥有全部 60 个目录权限；确保 `admin` 用户拥有 `admin` 角色且 `is_superuser=true`。
6. 现有自定义角色只做权限码映射，不改变授权范围；映射后若缺少 4.9 的读依赖，迁移脚本记录告警，由管理员决定是否补齐。
7. 现有无角色用户保持无角色；登录后仅工作台与个人中心可用，由管理员后续分配。
8. 迁移前必须备份数据库；迁移过程在事务中完成；迁移后执行第 8 节验收。

### 7.4 回滚方案

| 层级 | 回滚方式 |
|---|---|
| 数据库结构 | Alembic downgrade 删除新增字段 |
| 权限数据 | 从迁移前备份恢复；通配权限记录无法自动还原，需备份 |
| 后端代码 | 回滚到上一版本；旧代码不读取新增字段，兼容 |
| 前端代码 | 回滚到上一版本；旧前端不调用 `/auth/me` |
| 发布顺序 | 建议后端先发布、前端随后发布；同版本窗口内完成，避免新旧契约长期并存 |

> 注意：401/403 的 HTTP 状态变化会影响前端行为，前后端必须同版本发布，不能只升级一端。

---

## 8. 验收标准

### 8.1 后端验收

| 编号 | 验收项 | 预期结果 |
|---|---|---|
| BE-01 | 匿名访问 70 个需权限接口 | 全部 401 |
| BE-02 | 匿名访问 `/users/me`、`/auth/me` | 全部 401 |
| BE-03 | 匿名访问公开白名单 | 正常返回 |
| BE-04 | 无角色用户访问业务接口 | 全部 403；`/users/me`、`/auth/me` 200 |
| BE-05 | viewer 访问业务模块所有 `:read` 接口 | 200；系统管理 `:read` 接口 403 |
| BE-06 | viewer 访问任意写接口 | 403 |
| BE-07 | operator 访问 Agent/Prompt/知识库/工具/文档/分段读写接口 | 200；模型/供应商写接口 403 |
| BE-08 | operator 访问用户/角色/权限管理接口 | 403 |
| BE-09 | admin 角色非超管用户访问业务接口与权限查看/修改接口 | 业务接口与权限查看/修改接口 200；修改系统角色 403；授予 admin 角色 403 |
| BE-10 | 超管（无任何角色）访问全部接口 | 200（超管绕过；自锁保护类操作除外） |
| BE-11 | 登录响应字段 | 含 user、roles、permissions；权限为并集且去重 |
| BE-12 | `/auth/me` 返回 | 与登录身份一致 |
| BE-13 | 角色权限变更后下一次请求 | 立即按新权限判定，无需重新登录 |
| BE-14 | 用户 `is_active=false` 后使用旧 token | 401（测试环境可通过数据库置位验证） |
| BE-15 | 权限变更后前端 403 刷新身份 | 身份刷新后菜单/按钮修正 |
| BE-16 | 创建用户未选角色 | HTTP 200 + code 400，用户未创建 |
| BE-17 | 分配空角色列表 | HTTP 200 + code 400 |
| BE-18 | 删除系统角色 | HTTP 403 + code 403 |
| BE-19 | 删除被用户引用的自定义角色 | HTTP 200 + code 409，角色未删除 |
| BE-20 | 迁移后孤儿权限清理 | `permissions` 表仅含 52+8；`user:update` 等目录外权限被删除 |
| BE-21 | 删除自己 / 最后一个超管 | HTTP 403 + code 403 |
| BE-22 | 非超管授予 admin 角色 | HTTP 403 + code 403 |
| BE-23 | 非超管授予自身没有的权限 | HTTP 403 + code 403 |
| BE-24 | 权限码与接口映射覆盖率 | 70/70，无遗漏、无目录外码 |
| BE-25 | RBAC 变更日志 | 关键操作均有结构化日志 |
| BE-26 | 现有 admin 业务演示流程 | Agent/模型/Prompt/知识库/工具/用户/角色 CRUD 0 回归；有意变更除外 |
| BE-27 | `POST /users` 原子创建 | `role_ids` 必填；用户与角色同一事务；空列表返回 HTTP 200 + code 400 |
| BE-28 | 列表与详情返回契约 | `/users`、`/users/search` 返回 `roles`；`RoleRead` 含 `is_system`；`PermissionRead` 含 `module`/`is_system` |
| BE-29 | 自定义角色写权限依赖 | 缺少对应 `read` 依赖时保存返回 HTTP 200 + code 400 |
| BE-30 | 权限新增/删除接口 | 已移除（404/405）；权限页无新增/删除入口 |

### 8.2 前端验收

| 编号 | 验收项 | 预期结果 |
|---|---|---|
| FE-01 | admin 登录 | 菜单全量、所有按钮可见、所有页面可进 |
| FE-02 | operator 登录 | 业务菜单可见；系统管理不可见；Agent/Prompt/知识库/工具/文档/分段写按钮可见；模型/供应商只读；系统管理 URL 直接访问进 403 |
| FE-03 | viewer 登录 | 业务菜单可见；新增/编辑/删除/发布按钮不渲染；写接口 403 提示 |
| FE-04 | 无角色用户登录 | 仅工作台、个人中心、设置；业务菜单全部隐藏；直接访问业务 URL 进 403 |
| FE-05 | 登录后右上角身份 | 显示真实用户名、邮箱，不再写死“管理员” |
| FE-06 | token 过期 | 自动清 token，跳转登录，登录后回跳原页面 |
| FE-07 | 接口 403 | 不退出登录；显示无权限提示；身份刷新 |
| FE-08 | 直接访问无权限路由 | 进入 403 页面，不白屏、不跳登录 |
| FE-09 | 新建用户 | 角色必选，未选无法提交；列表展示角色 |
| FE-10 | 角色管理 | 系统角色有标识；系统角色删除禁用；admin 权限只读 |
| FE-11 | 权限管理 | 只读目录；可编辑名称/描述；无新增/删除入口 |
| FE-12 | 菜单/路由/按钮一致性 | 同一权限码驱动三处，无矛盾 |
| FE-13 | 刷新页面 | 身份恢复，菜单不闪烁、不丢失 |
| FE-14 | 退出登录 | 清 token 与身份，回登录页；后退不能回到业务页 |
| FE-15 | Mock 模式 | 仍可正常开发；真实模式验收通过 |

### 8.3 验收账号建议

| 账号 | 角色 | 用途 |
|---|---|---|
| `admin / 123456` | admin + 超管 | 全功能回归、系统管理 |
| `operator / 123456` | operator | 业务全功能、系统管理拒绝 |
| `viewer / 123456` | viewer | 只读、写操作拒绝 |
| 测试无角色用户 | 无角色 | 仅工作台/个人中心；可由测试环境直接清空角色构造 |

> 除 admin 外的演示账号由初始化脚本或测试夹具创建，生产环境可删除。

---

## 9. 风险、依赖与约束

### 9.1 风险

| 风险 | 影响 | 缓解措施 |
|---|---|---|
| 超管自锁 | 系统无法管理 | 最后超管保护、删除自己保护、系统角色保护；保留运维恢复手册 |
| 401/403 契约变更 | 旧前端行为异常 | 前后端同版本发布；前端同时兼容 HTTP 状态与业务码 |
| 权限目录与接口漂移 | 某些接口无校验或校验了不存在的权限 | 权限目录单一事实来源；接口映射测试覆盖 70 个接口 |
| 迁移覆盖自定义调整 | 管理员手工配置丢失 | 只迁移 V1 通配/旧码；operator 仅在权限集合等于 V1 默认值时一次性升级；迁移前备份 |
| 性能下降 | 每次请求多查角色权限 | 预加载避免 N+1；本期数据量小；后续按需加 Redis |
| 前端权限过期 | 菜单与后端不一致 | 403 时刷新身份；页面刷新时拉取 `/auth/me` |
| 工作台/预留模块接口不可用 | 登录后落地页或菜单页报错 | 工作台/对话/统计等后端接口不在本期范围；前端显示空态/占位，不阻断登录 |
| 预留模块被误认为已受保护 | 安全误判 | 预留权限明确标注“仅前端可见性”；后端接口落地时补校验 |
| 权限管理页误建无效权限 | 管理员困惑 | 本期移除新增/删除接口，权限目录只读 |

### 9.2 依赖

| 依赖 | 说明 |
|---|---|
| Alembic | 新增字段迁移 |
| 现有 JWT / 验证码 | 登录链路不变 |
| 现有 `lazy="selectin"` | 角色、权限预加载基础已具备 |
| 前端 `AuthGuard` / `apiClient` | 在现有基础上扩展，不重写路由体系 |
| 初始化脚本 | 权限目录同步、角色矩阵初始化、通配权限迁移 |

### 9.3 约束

1. 不改变现有统一响应结构 `{code, message, data}`；仅认证/权限异常增加 HTTP 状态语义。
2. 除本期明确移除的权限新增/删除接口外，不改变现有业务接口路径与方法，避免前端大规模改调用。
3. 不引入新的权限框架或第三方 RBAC 库，沿用现有 FastAPI 依赖注入。
4. 权限码必须与前后端代码、数据库记录三处一致。
5. 所有权限判断必须在后端执行；前端只做体验优化。
6. 生产环境必须关闭或保护 Swagger 文档入口（部署要求，非本期代码范围）。

---

## 10. 范围边界与后续演进

### 10.1 本期范围（V2）

- 52 个生效权限码 + 8 个预留权限码。
- 70 个接口的后端权限校验。
- 移除权限新增/删除接口与页面入口。
- 登录/`auth/me` 身份下发。
- 前端菜单、路由、按钮、403 页面。
- 新建用户强制角色，用户列表返回角色。
- 系统角色、超管、自锁、越权授予保护。
- 通配权限迁移、孤儿权限清理与预置数据同步。
- RBAC 变更结构化日志。

### 10.2 后续版本（V3 及以后）

| 方向 | 说明 |
|---|---|
| 数据范围权限 | 角色增加 `data_scope`（全部/部门/仅本人），按 `created_by` 过滤 |
| 组织与多租户 | 部门树、租户隔离、跨租户超管 |
| 审计中心 | 审计数据表、查询页面、导出、告警 |
| API Key 权限 | API Key 绑定权限范围、速率限制、调用审计 |
| 权限缓存 | Redis 缓存用户有效权限，变更时失效 |
| 权限申请审批 | 用户申请 → 管理员审批 → 自动授权 |
| 临时权限 | 权限有效期、到期自动回收 |
| SSO / LDAP | 企业统一登录 |
| 前端实时推送 | 权限变更后 WebSocket/SSE 通知在线用户 |

### 10.3 明确不做（本期）

- 不实现数据行级隔离。
- 不实现组织/部门/多租户。
- 不实现 SSO/LDAP/OAuth。
- 不实现 API Key 权限范围。
- 不实现审计数据表与审计页面。
- 不实现权限审批流、临时权限、权限有效期。
- 不新增用户禁用/编辑接口；现有 `is_active` 校验保留，禁用保护规则在后续提供接口时生效。
- 不实现工作台/对话/统计等预留模块的后端接口。
- 不实现前端实时推送。
- 除本期明确要求的登录身份、用户角色列表、角色/权限 Schema 增量外，不重构现有业务模块的接口路径与返回结构。

---

## 11. 决策记录

### 11.1 用户已确认决策

| 编号 | 决策 | 结论 | 影响 |
|---|---|---|---|
| D-01 | 权限模型 | **功能权限细粒度**（标准 RBAC），不做数据范围 | 权限码到资源+动作；列表不做 `created_by` 过滤 |
| D-02 | 新建用户角色策略 | **创建时必须至少分配一个角色**；历史上无角色用户仅工作台/个人中心 | 创建用户接口与页面增加必选校验；无角色用户受限登录 |

### 11.2 分析师建议决策（可在评审中修改）

| 编号 | 决策 | 建议 | 理由 |
|---|---|---|---|
| D-03 | 超管绕过 | `is_superuser=true` 绕过所有权限校验 | 避免权限配置错误导致平台不可管理 |
| D-04 | 系统角色保护 | admin/operator/viewer 不可删除、code 不可改；admin 权限不可裁剪 | 防止自锁与演示数据被破坏 |
| D-05 | 权限目录只读 | 权限管理页只允许编辑名称/描述；权限新增/删除接口与页面入口一并移除 | 权限码静态绑定接口，随意新增会产生“建了但不生效”的误解 |
| D-06 | 401/403 语义 | 使用 HTTP 401/403 + 响应体 code 双标识 | 前端可准确区分登录失效与权限不足 |
| D-07 | 权限实时性 | 每次请求查库，不做 token 内嵌、不做 Redis 缓存 | 正确性优先；当前数据量小 |
| D-08 | 权限变更即时生效 | 无需重新登录 | 符合企业权限管理预期 |
| D-09 | 越权授予限制 | 非超管只能授予自身权限子集；只有超管能授予 admin 角色 | 防止权限管理员自我提权 |
| D-10 | 审计范围 | 本期只写结构化日志，不做审计表/页面 | 控制范围；审计中心列入后续 |
| D-11 | 预留权限 | 对话/统计/API Key/审计/告警/配置先纳入目录，仅控制前端可见性 | 避免后续再次迁移权限模型；明确其非安全边界 |
| D-12 | `operator` 默认矩阵 | 业务全量 + 模型/供应商只读；无系统管理 | 运营人员不应管理用户/角色/权限 |
| D-13 | `viewer` 角色 | 新增内置只读角色 | 提供最小权限模板，便于新建用户时直接授权 |
| D-14 | 权限管理接口 | 移除新增/删除权限接口，仅保留查看与名称/描述修改 | 权限码静态绑定接口，孤儿权限无法执行 |
| D-15 | 用户禁用接口 | 本期不新增；现有 `is_active` 校验保留，禁用保护规则在后续提供接口时生效 | 控制范围，避免新增需求外的用户管理接口 |

### 11.3 待技术评审事项（不阻塞需求评审）

| 编号 | 事项 | 建议 |
|---|---|---|
| T-01 | 权限校验的实现形式（依赖类 / 装饰器 / 路由依赖） | 统一依赖，具体形式由后端评审决定 |
| T-02 | 401/403 异常类的划分 | 新增认证异常/权限异常，或由异常处理器按 code 映射 HTTP 状态 |
| T-03 | 是否本期引入 Redis 权限缓存 | 建议不引入，后续按性能数据决定 |
| T-04 | `agent:start` / `agent:stop` 是否合并为 `agent:operate` | 建议保留拆分，语义更清晰 |
| T-05 | `model:test`、`agent:test` 何时启用 | 对应后端接口落地时启用 |
| T-06 | 审计日志是否同时落库 | 本期只落文件日志，后续评估 |
| T-07 | 权限同步脚本的触发方式（启动时 / 手动命令） | 建议手动命令 + 启动时只做缺失检查，避免启动副作用 |
| T-08 | 前端权限状态的刷新频率 | 登录、刷新、403 时刷新；是否增加定时轮询由前端评审决定 |

---

## 12. 自动审核记录

> 本节在文档完成后由自动审核补充。审核范围：需求完整性、权限目录与接口映射一致性、验收标准可执行性、与 V1 的兼容性、是否存在未决的用户级问题。

### 12.1 审核结论

- 已执行两轮独立自动审核：**可实施性审核**（规划视角）与**对抗性一致性审核**（PRD 与代码/数据库对照）。
- 覆盖范围：现有 76 个路由接口、52+8 权限码、70 个权限映射接口、三张内置角色矩阵、迁移规则、前端路由/菜单/按钮映射。
- 共发现 19 项问题：1 个阻断项、9 个重要项、9 个一般项。全部已在文档中修正，无未决的用户级问题。
- 结论：**通过自动审核，进入用户终审。**

### 12.2 审核发现与处理

| 编号 | 级别 | 审核发现 | 处理 | 位置 |
|---|---|---|---|---|
| A-01 | 阻断 | 现有 `operator` 角色迁移后既不匹配 V1 默认，也不匹配 V2 矩阵（会保留系统读权限、缺少业务权限） | 增加“权限集合等于 V1 默认则一次性升级为 V2 矩阵”的迁移规则 | 7.2、7.3 |
| A-02 | 重要 | `user:update` 存在于种子数据但 V2 无绑定接口，迁移遗漏 | 迁移时删除孤儿权限及其角色关联 | 7.3、BE-20 |
| A-03 | 重要 | 保留权限 `POST/DELETE /permissions` 会产生无法绑定接口的孤儿权限 | 移除接口与页面入口，权限目录固定为 52+8 | 4.4、5.3.3、D-14 |
| A-04 | 重要 | `RoleRead` 缺 `is_system`，`PermissionRead` 缺 `module`/`is_system`，前端无法识别系统角色 | 增加 Schema 增量要求 | 5.4.4 |
| A-05 | 重要 | `POST /users` 没有 `role_ids`，无法强制“至少一个角色” | `UserCreate` 增加 `role_ids`，创建与绑定同事务 | 5.4.4、5.7、BE-27 |
| A-06 | 重要 | 用户列表/搜索返回 `UserRead`，不含角色，无法展示角色 | 列表/搜索返回角色，预加载避免 N+1 | 5.4.4、BE-28 |
| A-07 | 重要 | 治理规则引用“禁用用户”，但系统没有禁用接口 | 明确本期不新增禁用接口；现有 `is_active` 校验保留，禁用保护规则后续生效 | R8、4.8、5.7、D-15 |
| A-08 | 重要 | 现有代码明文打印 token（`deps.py`、`auth/service.py`） | 明确要求移除 token 明文日志 | 5.8 |
| A-09 | 重要 | “0 回归”与 V2 有意移除的权限 CRUD、系统角色删除限制冲突 | 明确有意变更清单，将 0 回归限定为业务 CRUD | 2.2、2.4、BE-26 |
| A-10 | 重要 | 400/409 是 HTTP 状态还是业务码不清晰 | 明确 401/403 用 HTTP 状态；400/409 用 HTTP 200 + 业务码 | 4.8、5.5 |
| A-11 | 一般 | `operator` 的模型/供应商只读与 FE-02 “业务写按钮可见”口径冲突 | 明确 operator 仅在 Agent/Prompt/KB/Tool/文档/分段可见写按钮 | FE-02、BE-07 |
| A-12 | 一般 | BE-09 “权限管理接口 200”与权限新增/删除超管专属混淆 | 权限新增/删除已移除；BE-09 限定为权限查看/修改 | BE-09 |
| A-13 | 一般 | 接口计数未说明是否包含 `/health` | 明确计数不含应用级 `/health` | 5.3 |
| A-14 | 一般 | 自定义角色只有 `provider:read` 时没有菜单落点 | 增加父级 `read` 依赖说明与 4.9 依赖表 | 6.3、4.9 |
| A-15 | 一般 | 预留模块并非都走 Mock，真实模式可能调用不存在的接口 | 改为“后端接口未实现，是否 Mock 取决于配置”，并明确工作台空态要求 | 4.5、6.3、9.1 |
| A-16 | 一般 | Mock 角色数据使用 `*`、`agent:write` 等目录外码 | Mock 必须使用 52+8 的 60 个目录码 | 6.7 |
| A-17 | 一般 | `RoleUpdate`/`PermissionUpdate` 会静默忽略 `code` 字段 | 明确显式拒绝 `code` 字段 | 4.8、5.4.4 |
| A-18 | 一般 | 自定义角色写权限缺少对应读权限，页面选择器无法加载 | 增加 4.9 权限依赖规则，保存时校验 | 4.9、BE-29 |
| A-19 | 一般 | 工作台数据接口不在本期范围，可能影响默认落地页 | 明确本期只保证可进入工作台，接口缺失时显示空态 | 6.3、9.1、10.3 |

### 12.3 用户审核意见

- **2026-12-02：用户终审通过。** 批准提交 `docs/prd/PROJECT_PRD_V2.md` 并推送到 GitHub。
- 审核范围：两项用户已确认决策（细粒度功能权限、创建用户必须分配角色）；四项分析师决策（移除权限新增/删除接口、operator 默认矩阵、自定义角色读依赖、本期不新增用户禁用接口）。
- 提交范围：仅 `docs/prd/PROJECT_PRD_V2.md`；工作区其他既有修改不纳入本次提交。

---

## 附录 A：与 V1 的差异

| 项目 | V1 描述 | V2 修正 |
|---|---|---|
| RBAC 状态 | “✅ 已实现” | 修正为“数据模型与 CRUD 已实现，鉴权链路未闭环”；V2 补齐 |
| 权限码 | `agent:*`、`model:*` 等通配码 | 替换为 52 个细粒度权限码 + 8 个预留码 |
| 接口鉴权 | 仅 `/users/me`、知识库上传使用登录校验 | 70 个接口全部登录 + 权限校验 |
| 登录响应 | 仅 token | token + user + roles + permissions |
| 前端守卫 | 仅判断 token | 登录 + 路由权限 + 菜单过滤 + 按钮控制 + 403 |
| 新建用户 | 不要求角色 | 必须至少一个角色；创建与角色绑定同事务；列表返回角色 |
| 权限管理页 | 完整 CRUD | 只读目录，仅编辑名称/描述；新增/删除接口移除 |
| 孤儿权限 | `user:update` 等存在但无绑定接口 | 迁移时删除，目录只保留 52+8 |
| 401/403 | 统一 HTTP 200 + 业务码 | 401/403 同时使用 HTTP 状态与业务码 |
| 角色保护 | 无 | 系统角色、最后超管、自锁、越权授予均有规则 |
| 权限变更生效 | 无机制 | 下一次请求即时生效 |
| 审计 | 无 | 结构化日志留痕；审计页面后续 |

## 附录 B：权限码速查（按模块）

```text
系统管理：user:read, user:create, user:delete, user:assign_role,
         role:read, role:create, role:update, role:delete, role:assign_permission,
         permission:read, permission:update

模型供应商：provider:read, provider:create, provider:update, provider:delete, provider:test,
           model:read, model:create, model:update, model:delete

Prompt：prompt:read, prompt:create, prompt:update, prompt:delete, prompt:publish, prompt:rollback

知识库：knowledge:read, knowledge:create, knowledge:update, knowledge:delete,
       knowledge:config, knowledge:test,
       document:upload, document:delete, document:retry,
       segment:read, segment:update, segment:delete

工具：tool:read, tool:create, tool:update, tool:delete, tool:test, tool:enable

Agent：agent:read, agent:create, agent:update, agent:delete,
      agent:start, agent:stop, agent:publish, agent:rollback

预留：model:test, agent:test, conversation:read, analytics:read,
     apikey:read, audit:read, alert:read, settings:read
```

---

**文档结束。**
