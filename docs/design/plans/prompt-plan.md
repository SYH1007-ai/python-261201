# Prompt 模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为 Prompt 的 CRUD、版本、发布、回滚接口接入 RBAC 权限，并验证 operator 可写、viewer 只读。  
> **架构**：不改变 Prompt 的版本快照逻辑；在 `api.py` 增加 `require_permission`；测试覆盖四类账号与版本操作。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.4、6.5.3。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 权限码：`prompt:read/create/update/delete/publish/rollback`。
- operator 拥有全部 Prompt 权限；viewer 仅 `prompt:read`。
- 发布/回滚必须分别校验，不能用 update 或 publish 代替 rollback。
- 不改变现有版本快照、当前版本、发布者等业务逻辑。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问任意 Prompt 接口 | 401 |
| viewer 读列表/详情/版本 | 200 |
| viewer 新建/编辑/删除/发布/回滚 | 403 |
| operator 全部 Prompt 操作 | 200 |
| 只有 update 没有 publish 的角色 | 发布 403 |
| 只有 publish 没有 rollback 的角色 | 回滚 403 |
| 发布/回滚不存在的 Prompt | 有权限 404，无权限 403 |
| 回滚后版本/当前标记 | 保持现有业务行为 |

## 现状与范围

| 方法 | 路径 | 目标权限 |
|---|---|---|
| GET | `/prompts` | `prompt:read` |
| GET | `/prompts/{id}` | `prompt:read` |
| GET | `/prompts/{id}/versions` | `prompt:read` |
| POST | `/prompts` | `prompt:create` |
| PUT | `/prompts/{id}` | `prompt:update` |
| DELETE | `/prompts/{id}` | `prompt:delete` |
| POST | `/prompts/{id}/publish` | `prompt:publish` |
| POST | `/prompts/{id}/rollback` | `prompt:rollback` |

**不在本计划**：Prompt 前端页面、变量校验/预览增强。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/prompt/api.py` | 8 个接口权限依赖 |
| 测试 | `test/test_prompt_rbac.py` | 权限矩阵、版本操作 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | Prompt 路由 | 无 | 每个接口增加对应 `require_permission` |
| 产出 | `test_prompt_rbac.py` | 无 | 8 接口 × 四类账号 |

---

## Task 1: 读接口接入 `prompt:read`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/prompt/api.py` | list/detail/versions |
| 测试 | `test/test_prompt_rbac.py` | 读权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_prompt_read_matrix`，断言：

1. 匿名 3 个读接口 → 401；
2. viewer/operator/admin → 200；
3. 无角色 → 403；
4. 有权限但 Prompt 不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_prompt_rbac.py -k "read" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

为 list/detail/versions 增加 `prompt:read`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_prompt_rbac.py -k "read" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Prompt 读接口接入权限`

---

## Task 2: CRUD 写接口接入

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/prompt/api.py` | create/update/delete |
| 测试 | `test/test_prompt_rbac.py` | 写权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_prompt_crud_matrix`，断言：

1. 匿名 → 401；
2. viewer → 403；
3. operator/admin → 200；
4. 删除不存在：有权限 404，无权限 403；
5. 更新不改变版本号/版本快照逻辑。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_prompt_rbac.py -k "crud" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `prompt:create/update/delete`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_prompt_rbac.py -k "crud" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Prompt CRUD 接入权限`

---

## Task 3: 发布/回滚接入独立权限

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/prompt/api.py` | publish/rollback |
| 测试 | `test/test_prompt_rbac.py` | 独立权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_prompt_publish_requires_publish_permission`、`test_prompt_rollback_requires_rollback_permission`，断言：

1. 有 `prompt:update` 无 `prompt:publish` 的自定义角色发布 → 403；
2. 有 `prompt:publish` 无 `prompt:rollback` 的角色回滚 → 403；
3. operator/admin 发布/回滚 → 200；
4. viewer 发布/回滚 → 403；
5. 资源不存在时：有权限 404，无权限 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_prompt_rbac.py -k "publish or rollback" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `prompt:publish`、`prompt:rollback`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_prompt_rbac.py -k "publish or rollback" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`Prompt 发布回滚独立权限`

---

## Task 4: 全矩阵与回归

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_prompt_rbac.py` | 全矩阵 |

**步骤**

- [ ] **Step 1: 写参数化矩阵测试**

覆盖 8 个接口 × admin/operator/viewer/no-role/anonymous。

- [ ] **Step 2: 运行确认失败**

运行：`pytest test/test_prompt_rbac.py -k "matrix" -v`

- [ ] **Step 3: 修正遗漏**

仅修正依赖。

- [ ] **Step 4: 运行模块测试**

运行：`pytest test/test_prompt_rbac.py -v`  
预期：全部 PASS；现有 Prompt 版本/发布/回滚测试不回归。

- [ ] **Step 5: 提交**

提交信息：`Prompt 权限矩阵测试`

---

## 验收清单

- [ ] 8 个接口全部接入权限码；
- [ ] viewer 只读；
- [ ] operator 全通；
- [ ] publish/rollback 独立校验；
- [ ] 401/403/404 顺序正确；
- [ ] 版本快照/发布者/当前版本逻辑不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 把 publish 当作 update | 独立权限码与测试 |
| 回滚被 publish 覆盖 | 独立权限码与测试 |
| operator 被误限 | V3 矩阵明确 operator 全部 Prompt 权限 |
| 版本逻辑被改 | 只加依赖，不改变 Service |
