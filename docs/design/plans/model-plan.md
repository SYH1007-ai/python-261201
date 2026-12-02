# 模型模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为现有模型 CRUD 接口接入 RBAC 权限，并明确 `model:test` 为预留权限、本期不接入后端。  
> **架构**：不改变 Model 的 Service/Repository；在 `api.py` 增加 `require_permission`；测试覆盖四类账号。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.4、6.4.5、6.5.3。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 仅使用 `model:read/create/update/delete` 四个权限码。
- `model:test` 为预留权限，后端无测试接口；前端模型测试页暂按 `model:read` 放行。
- 匿名 401、无权限 403、有权限 404/200。
- 不改变模型字段与供应商关联逻辑。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问模型接口 | 401 |
| viewer/operator 读模型 | 200 |
| viewer/operator 新增/修改/删除 | 403 |
| admin 全通 | 200 |
| `model_id` 重复创建 | 保持现有业务错误，不因权限改造改变 |
| 有权限但模型不存在 | 404 |
| 无权限且模型不存在 | 403，不泄露存在性 |
| 前端模型测试页 | 本期不要求 `model:test` 后端校验 |

## 现状与范围

| 方法 | 路径 | 目标权限 |
|---|---|---|
| GET | `/models` | `model:read` |
| GET | `/models/{id}` | `model:read` |
| POST | `/models` | `model:create` |
| PUT | `/models/{id}` | `model:update` |
| DELETE | `/models/{id}` | `model:delete` |

**不在本计划**：模型测试接口（V3 预留）、模型前端页面。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/model/api.py` | 5 个接口权限依赖 |
| 测试 | `test/test_model_rbac.py` | 权限矩阵与回归 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | Model 路由 | 无 | 每个接口增加对应 `require_permission` |
| 产出 | `test_model_rbac.py` | 无 | 5 接口 × 四类账号 |

---

## Task 1: 读接口接入 `model:read`

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/model/api.py` | list/detail |
| 测试 | `test/test_model_rbac.py` | 读权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_model_read_matrix`，断言：

1. 匿名 list/detail → 401；
2. viewer/operator/admin → 200；
3. 无角色 → 403；
4. 有权限但 id 不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_model_rbac.py -k "read" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

list/detail 增加 `model:read` 依赖。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_model_rbac.py -k "read" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`模型读接口接入权限`

---

## Task 2: 写接口接入 create/update/delete

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/model/api.py` | 写接口 |
| 测试 | `test/test_model_rbac.py` | 写权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_model_write_matrix`，断言：

1. 匿名创建/更新/删除 → 401；
2. viewer/operator → 403；
3. admin → 200；
4. 删除不存在 id：admin 404，无权限 403；
5. 创建重复 `model_id` 仍返回现有业务错误。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_model_rbac.py -k "write" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `model:create/update/delete` 依赖。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_model_rbac.py -k "write" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`模型写接口接入权限`

---

## Task 3: 全矩阵与回归

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_model_rbac.py` | 全矩阵 |

**步骤**

- [ ] **Step 1: 写参数化矩阵测试**

覆盖 5 个接口 × admin/operator/viewer/no-role/anonymous。

- [ ] **Step 2: 运行确认失败**

运行：`pytest test/test_model_rbac.py -k "matrix" -v`

- [ ] **Step 3: 修正遗漏**

仅修正依赖，不改变业务逻辑。

- [ ] **Step 4: 运行模块测试**

运行：`pytest test/test_model_rbac.py -v`  
预期：全部 PASS；现有模型测试不回归。

- [ ] **Step 5: 提交**

提交信息：`模型权限矩阵测试`

---

## 验收清单

- [ ] 5 个接口全部接入权限码；
- [ ] viewer/operator 只读；
- [ ] admin 全通；
- [ ] 401/403/404 顺序正确；
- [ ] `model:test` 未被误接入后端；
- [ ] 现有模型 CRUD 不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 把 `model:test` 误加到后端 | V3 明确预留；计划与测试均不引用 |
| operator 被误授予写权限 | 矩阵只给 `model:read` |
| 403/404 顺序 | 依赖先执行，查询后执行 |
