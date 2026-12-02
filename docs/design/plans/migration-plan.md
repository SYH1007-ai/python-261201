# 数据迁移与预置数据实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为 RBAC 增加数据库字段，建立可重复的权限目录/角色矩阵同步，并安全迁移 V1 的通配权限与旧 operator 角色。  
> **架构**：Alembic 负责结构变更；`permission/sync.py` 负责数据同步与迁移；`sync_rbac.py` 提供命令行入口；`bootstrap_db.py` 只做缺失检查，避免每次启动覆盖手工调整。  
> **技术栈**：Alembic、SQLAlchemy 2.0 async、SQLite（测试）、pytest、pytest-asyncio。  
> **依赖**：`rbac-core-plan.md`（权限目录常量）。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.7。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 运行时权限目录以 `src/modules/permission/catalog.py` 为唯一事实来源；数据库只做同步。
- 迁移必须可重复：连续执行两次结果一致，不产生重复权限、重复关联。
- 迁移前备份数据库；迁移过程在事务中完成；失败回滚。
- 不得删除自定义角色，不得扩大/缩小自定义角色原有访问范围。
- 不得覆盖管理员对 operator/viewer 的手工调整（仅当等于 V1 默认时一次性升级）。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 现有 operator 权限恰为 `user:list`、`role:list`、`permission:list` | 一次性替换为 V3 operator 矩阵 |
| operator 已被管理员手工调整 | 保留现有权限，不覆盖 |
| 数据库存在 `user:update` | 迁移时删除及其角色关联，不留在目录 |
| 同步连续执行两次 | 不产生重复权限/角色/关联 |
| admin 角色存在目录外权限 | 同步移除，只保留 60 个目录权限 |
| 自定义角色有 `agent:*` | 映射为全部 agent 权限码，不改变访问范围 |
| 迁移失败 | 事务回滚，数据库保持迁移前状态 |
| downgrade | 删除新增字段；数据恢复依赖备份 |

## 现状与范围

| 项目 | 现状 | 本计划处理 |
|---|---|---|
| `roles` | 无 `is_system` | 新增字段并回填系统角色 |
| `permissions` | 无 `module`、`is_system` | 新增字段并回填 |
| 权限种子 | `init_data.py` 中为通配码 | 新建代码目录 + 同步脚本 |
| operator | 仅 `user:list`、`role:list`、`permission:list` | 检测 V1 默认后一次性升级 |
| viewer | 不存在 | 创建并写入默认矩阵 |
| `user:update` | 存在但无接口 | 删除 |
| admin 角色/用户 | 已有 | 确保 60 个权限、admin 角色、超管 |

**不在本计划**：业务接口权限声明、登录响应、前端权限控制。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 创建 | `alembic/versions/<rev>_rbac_v3_fields.py` | 新增 `roles.is_system`、`permissions.module`、`permissions.is_system` |
| 创建 | `src/modules/permission/sync.py` | 目录同步、旧码迁移、operator 重置、admin/viewer 保障 |
| 创建 | `sync_rbac.py` | CLI：`--check` / `--apply` |
| 修改 | `bootstrap_db.py` | 迁移后调用 `sync_rbac.py --check` |
| 测试 | `test/test_rbac_migration.py` | 结构、同步、迁移、幂等、回滚 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 产出 | `SyncReport` | 无 | 计数字段：created、updated、deleted、warnings、operator_reset |
| 产出 | `sync_permission_catalog` | `db` | 按 code upsert 52+8 权限；返回 `SyncReport` |
| 产出 | `ensure_builtin_roles` | `db` | 创建/更新 admin/operator/viewer，设置 `is_system=true`；返回报告 |
| 产出 | `migrate_legacy_permissions` | `db` | 旧码映射、孤儿删除；返回报告 |
| 产出 | `ensure_admin_user` | `db` | 确保 admin 角色拥有 60 权限、admin 用户为超管；返回报告 |
| 产出 | `sync_all` | `db` | 按顺序执行上述步骤，事务提交；返回合并报告 |
| 产出 | CLI | `--check` / `--apply` | `--check` 只报告差异；`--apply` 执行同步 |
| 修改 | `bootstrap_db.py` | 无 | 迁移后调用 `--check`，有差异时提示手动 `--apply` |

---

## Task 1: Alembic 结构变更

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建 | `alembic/versions/<rev>_rbac_v3_fields.py` | 三个字段 |
| 修改 | `src/modules/role/model.py` | `is_system` 映射 |
| 修改 | `src/modules/permission/model.py` | `module`、`is_system` 映射 |
| 测试 | `test/test_rbac_migration.py` | upgrade/downgrade |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_rbac_fields_exist_after_upgrade`，在临时 SQLite 数据库执行 `alembic upgrade head`，断言：

1. `roles` 表存在 `is_system`，默认值为 false；
2. `permissions` 表存在 `module`（非空）与 `is_system`（默认 true）；
3. 已有 admin/operator 行不因新增字段丢失。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py::test_rbac_fields_exist_after_upgrade -v`  
预期：FAIL，字段不存在。

- [ ] **Step 3: 实现迁移与模型**

修改 ORM 模型增加字段映射。生成 Alembic 迁移：

- `roles.is_system`：Boolean，非空，默认 false；
- `permissions.module`：String(50)，先允许空/给默认，回填后改非空；或使用分批迁移；
- `permissions.is_system`：Boolean，非空，默认 true；
- 为 `permissions.module` 增加普通索引；
- downgrade 删除上述字段与索引。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py::test_rbac_fields_exist_after_upgrade -v`  
预期：PASS；再执行 `alembic downgrade -1` 验证可回滚。

- [ ] **Step 5: 提交**

提交信息：`RBAC 数据库字段迁移`

---

## Task 2: 权限目录幂等同步

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 创建 | `src/modules/permission/sync.py` | `sync_permission_catalog` |
| 测试 | `test/test_rbac_migration.py` | 创建/更新/幂等 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_sync_permission_catalog_creates_60`、`test_sync_permission_catalog_is_idempotent`、`test_sync_permission_catalog_updates_metadata`，断言：

1. 空库同步后恰好 52 个生效 + 8 个预留；
2. 连续同步两次，权限总数仍为 60，无重复；
3. 修改目录中的名称/模块后再次同步，数据库记录更新；
4. 目录中不存在的权限不被自动删除（孤儿清理由 Task 4 负责）。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py -k "permission_catalog" -v`  
预期：FAIL。

- [ ] **Step 3: 实现同步**

在 `sync.py` 中实现：

- 遍历 `ALL_PERMISSIONS`，按 `code` 查询；
- 不存在则创建；存在则更新 `name`、`module`、`is_system=true`；
- 记录 created/updated 数量；
- 不提交事务，由 `sync_all` 统一提交，便于测试回滚。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py -k "permission_catalog" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 权限目录幂等同步`

---

## Task 3: 内置角色与 operator 一次性升级

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/sync.py` | `ensure_builtin_roles` |
| 测试 | `test/test_rbac_migration.py` | 系统角色、V1 默认、手工调整 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_ensure_builtin_roles_creates_three`、`test_operator_v1_default_is_upgraded`、`test_operator_manual_adjustment_is_preserved`、`test_admin_role_cannot_be_trimmed`，断言：

1. 同步后存在 admin/operator/viewer，且 `is_system=true`；
2. operator 权限恰为 V1 默认三项时，替换为 V3 operator 矩阵；
3. operator 有额外手工权限时，不被 V3 矩阵覆盖；
4. admin 角色权限被补齐为 60 个；目录外关联被移除；
5. viewer 首次创建时写入默认只读矩阵。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py -k "builtin_roles or operator_v1 or operator_manual or admin_role" -v`  
预期：FAIL。

- [ ] **Step 3: 实现角色保障**

在 `sync.py` 中实现：

- 按 code 查找/创建 admin、operator、viewer；设置 `is_system=true`；
- 判断 operator 是否恰等于 V1 默认集合；是则替换为 V3 矩阵，并记录 `operator_reset=true`；
- 否则保留现有权限；
- admin 角色设置为 60 个目录权限，移除目录外关联；
- viewer 仅在首次创建或权限为空时写入默认矩阵；
- 记录 warnings。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py -k "builtin_roles or operator_v1 or operator_manual or admin_role" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 内置角色与 operator 一次性升级`

---

## Task 4: 旧权限码迁移与孤儿清理

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/sync.py` | `migrate_legacy_permissions` |
| 测试 | `test/test_rbac_migration.py` | 旧码、通配码、孤儿 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_legacy_codes_are_mapped`、`test_wildcard_codes_expand`、`test_user_update_is_deleted`、`test_custom_role_scope_is_preserved`，断言：

1. `user:list` → `user:read`；`role:list` → `role:read`；`permission:list` → `permission:read`；`role:assign` → `role:assign_permission`；
2. `agent:*` 展开为全部 agent 权限码；`knowledge:*` 展开为 knowledge/document/segment 全部码；
3. `user:update` 从 permissions 表删除，并删除其 role_permissions 关联；
4. 自定义角色原有资源范围不扩大、不缩小；
5. 迁移后 permissions 表只含 52+8 个目录码。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py -k "legacy_codes or wildcard or user_update or custom_role" -v`  
预期：FAIL。

- [ ] **Step 3: 实现迁移**

在 `sync.py` 中实现：

- 旧码映射表（与 V3 6.7.3 一致）；
- 通配码按资源前缀展开；
- 迁移角色关联后删除旧权限记录；
- 删除目录外权限（含 `user:update`）及关联；
- 保留自定义角色，只替换其权限关联。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py -k "legacy_codes or wildcard or user_update or custom_role" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 旧权限码迁移与孤儿清理`

---

## Task 5: admin 用户与超管保障

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/sync.py` | `ensure_admin_user` |
| 测试 | `test/test_rbac_migration.py` | admin 角色/超管/密码不变 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_admin_user_is_superuser_and_has_admin_role`、`test_admin_password_is_not_changed`，断言：

1. `admin` 用户存在、`is_superuser=true`、`is_active=true`；
2. admin 用户关联 admin 角色；
3. 同步不修改 admin 密码哈希；
4. admin 角色权限为 60 个目录码。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py -k "admin_user" -v`  
预期：FAIL。

- [ ] **Step 3: 实现保障**

在 `sync.py` 中：

- 按用户名查找 admin；不存在时不自动创建（避免生产意外），记录 warning；
- 存在则确保 `is_superuser=true`、`is_active=true`、关联 admin 角色；
- 不修改密码、邮箱等用户资料。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py -k "admin_user" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC admin 用户与超管保障`

---

## Task 6: `sync_all` 事务、CLI 与 bootstrap 集成

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/permission/sync.py` | `sync_all` |
| 创建 | `sync_rbac.py` | CLI |
| 修改 | `bootstrap_db.py` | `--check` 调用 |
| 测试 | `test/test_rbac_migration.py` | 事务、幂等、CLI |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_sync_all_is_idempotent`、`test_sync_all_rolls_back_on_error`、`test_cli_check_reports_diff`，断言：

1. `sync_all` 连续执行两次结果一致；
2. 中间步骤抛异常时事务回滚，数据库保持原状；
3. `--check` 在已有差异时返回非零退出码并输出差异摘要；
4. `--apply` 在成功时返回 0；
5. bootstrap 在迁移后调用 `--check`，不自动覆盖。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py -k "sync_all or cli" -v`  
预期：FAIL。

- [ ] **Step 3: 实现事务与 CLI**

- `sync_all` 按顺序执行：目录同步 → 内置角色 → 旧码迁移 → admin 保障；统一提交，异常回滚；
- `sync_rbac.py` 解析 `--check`/`--apply`，创建异步会话，调用 `sync_all` 或只读检查；
- `bootstrap_db.py` 在迁移成功后调用 `python sync_rbac.py --check`，有差异时打印提示，不阻断启动。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py -k "sync_all or cli" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 同步事务与 CLI 集成`

---

## Task 7: 迁移回滚与备份验证

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_rbac_migration.py` | downgrade、备份说明 |
| 修改 | `docs/design/plans/migration-plan.md` | 记录回滚步骤（本任务补充） |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_alembic_downgrade_removes_fields`、`test_sync_apply_requires_backup`，断言：

1. downgrade 后三个新增字段不存在；
2. CLI 在 `--apply` 前检测数据库备份文件或提示先备份（实现方式二选一：检查 `.bak` 或强制 `--force`）；
3. 回滚后旧代码可启动（不做旧代码运行测试，只做结构断言）。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_rbac_migration.py -k "downgrade or backup" -v`  
预期：FAIL。

- [ ] **Step 3: 实现回滚与备份保护**

- 确认 Alembic downgrade 删除字段与索引；
- CLI `--apply` 在未检测到备份时要求 `--force` 或打印明确警告；
- 在计划文档中记录备份/恢复步骤。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_rbac_migration.py -v`  
预期：全部 PASS。

- [ ] **Step 5: 提交**

提交信息：`RBAC 迁移回滚与备份保护`

---

## 验收清单

- [ ] 三个字段迁移可 upgrade/downgrade；
- [ ] 权限目录同步 60 个，幂等；
- [ ] admin/operator/viewer 三个系统角色存在且 `is_system=true`；
- [ ] operator V1 默认被一次性升级，手工调整保留；
- [ ] 旧码/通配码映射正确；
- [ ] `user:update` 等孤儿权限被删除；
- [ ] admin 角色 60 权限，admin 用户超管；
- [ ] `sync_all` 事务、幂等、失败回滚；
- [ ] CLI `--check` 不写入，`--apply` 写入；
- [ ] 迁移前备份提示与回滚步骤明确。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 生产库 operator 被误判为默认 | 严格比较权限集合；不匹配则保留并 warning |
| `permissions.module` 非空迁移失败 | 分批迁移：先加可空列、回填、再改非空 |
| 同步覆盖管理员手工调整 | operator/viewer 仅在默认/空时升级；admin 角色固定全量 |
| 迁移中断 | 事务 + 备份 + `bootstrap_db.py` 重建兜底 |
| 旧权限码映射遗漏 | 用 V3 6.7.3 表驱动测试；目录外权限统一删除 |
