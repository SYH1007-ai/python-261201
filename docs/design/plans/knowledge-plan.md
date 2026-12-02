# 知识库模块实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

> **执行方式**：使用 `subagent-driven-development` 或 `executing-plans` 按任务逐项执行。  
> **目标**：为知识库、文档、分段、配置与检索测试的 15 个接口接入 RBAC 权限，并验证 viewer 只读、operator 全量。  
> **架构**：不改变现有知识库/文档/分段 Service；在 `api.py` 按资源组增加 `require_permission`；上传接口保留当前用户写入 `uploaded_by`；测试覆盖四类账号。  
> **技术栈**：FastAPI、SQLAlchemy 2.0 async、MinIO、pytest。  
> **依赖**：`rbac-core-plan.md`、`migration-plan.md`。  
> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4.4、6.5.3。

## 全局约束

- 遵循 `README.md` 的 C-01 至 C-14。
- 权限码：`knowledge:read/create/update/delete/config/test`、`document:upload/delete/retry`、`segment:read/update/delete`。
- viewer 拥有 `knowledge:read`、`segment:read`；没有文档写、配置、检索测试权限。
- operator 拥有全部知识库权限。
- 知识库列表/详情/文档列表用 `knowledge:read`；分段列表用 `segment:read`，不要混用。
- 上传文档的 `uploaded_by` 仍写入当前用户 id；不要因权限改造丢失。

## Review Focus

| 输入 / 条件 | 期望行为 |
|---|---|
| 匿名访问任意知识库接口 | 401 |
| viewer 访问知识库/文档列表 | 200（knowledge:read） |
| viewer 访问分段列表 | 200（segment:read） |
| viewer 上传/删除/重试文档 | 403 |
| viewer 修改配置/检索测试 | 403 |
| operator 全部知识库操作 | 200 |
| 有 `knowledge:update` 无 `knowledge:test` | 检索测试 403 |
| 有 `document:upload` 无 `knowledge:read` | 角色分配阶段被 400 拦截（role-plan）；接口只校验 upload |
| 无权限且知识库不存在 | 403，不泄露存在性 |
| 有权限且知识库不存在 | 404 |

## 现状与范围

| 方法 | 路径 | 目标权限 |
|---|---|---|
| GET | `/knowledge-bases` | `knowledge:read` |
| GET | `/knowledge-bases/{kb_id}` | `knowledge:read` |
| GET | `/knowledge-bases/{kb_id}/documents` | `knowledge:read` |
| POST | `/knowledge-bases` | `knowledge:create` |
| PUT | `/knowledge-bases/{kb_id}` | `knowledge:update` |
| DELETE | `/knowledge-bases/{kb_id}` | `knowledge:delete` |
| PUT | `/knowledge-bases/{kb_id}/config` | `knowledge:config` |
| POST | `/knowledge-bases/{kb_id}/retrieval-test` | `knowledge:test` |
| POST | `/knowledge-bases/{kb_id}/documents` | `document:upload` |
| DELETE | `/knowledge-bases/{kb_id}/documents/{doc_id}` | `document:delete` |
| POST | `/knowledge-bases/{kb_id}/documents/{doc_id}/retry` | `document:retry` |
| GET | `/knowledge-bases/{kb_id}/segments` | `segment:read` |
| GET | `/knowledge-bases/{kb_id}/documents/{doc_id}/segments` | `segment:read` |
| PUT | `/knowledge-bases/{kb_id}/segments/{seg_id}` | `segment:update` |
| DELETE | `/knowledge-bases/{kb_id}/segments/{seg_id}` | `segment:delete` |

**不在本计划**：知识库前端页面、向量化/分段算法、MinIO 存储改造。

## 文件结构

| 操作 | 文件 | 职责 |
|---|---|---|
| 修改 | `src/modules/knowledge/api.py` | 15 个接口权限依赖 |
| 测试 | `test/test_knowledge_rbac.py` | 权限矩阵、上传归属、404/403 |

## 接口约定

| 类型 | 名称 | 输入 | 输出 / 行为 |
|---|---|---|---|
| 修改 | Knowledge 路由 | 无 | 每个接口增加对应 `require_permission` |
| 修改 | 上传接口 | 当前用户 | 保留 `uploaded_by` 写入 |
| 产出 | `test_knowledge_rbac.py` | 无 | 15 接口 × 四类账号 |

---

## Task 1: 知识库读接口

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/knowledge/api.py` | 列表/详情/文档列表 |
| 测试 | `test/test_knowledge_rbac.py` | 读权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_kb_read_matrix`，断言：

1. 匿名 3 个读接口 → 401；
2. viewer/operator/admin → 200；
3. 无角色 → 403；
4. 有权限但 kb_id 不存在 → 404。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_knowledge_rbac.py -k "kb_read" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

3 个读接口增加 `knowledge:read`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_knowledge_rbac.py -k "kb_read" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`知识库读接口接入权限`

---

## Task 2: 知识库 CRUD 写接口

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/knowledge/api.py` | create/update/delete |
| 测试 | `test/test_knowledge_rbac.py` | 写权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_kb_write_matrix`，断言：

1. 匿名 → 401；
2. viewer → 403；
3. operator/admin → 200；
4. 删除不存在：有权限 404，无权限 403；
5. 创建时 `created_by` 仍写入当前用户。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_knowledge_rbac.py -k "kb_write" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `knowledge:create/update/delete`；创建接口将当前用户传入 Service。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_knowledge_rbac.py -k "kb_write" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`知识库 CRUD 接入权限`

---

## Task 3: 配置与检索测试

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/knowledge/api.py` | config/retrieval-test |
| 测试 | `test/test_knowledge_rbac.py` | 独立权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_kb_config_requires_config_permission`、`test_kb_retrieval_requires_test_permission`，断言：

1. 有 `knowledge:update` 无 `knowledge:config` → 配置 403；
2. 有 `knowledge:config` 无 `knowledge:test` → 检索测试 403；
3. operator/admin → 200；
4. viewer → 403；
5. 不存在 kb_id：有权限 404，无权限 403。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_knowledge_rbac.py -k "config or retrieval" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `knowledge:config`、`knowledge:test`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_knowledge_rbac.py -k "config or retrieval" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`知识库配置与检索测试权限`

---

## Task 4: 文档上传/删除/重试

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/knowledge/api.py` | 文档写接口 |
| 测试 | `test/test_knowledge_rbac.py` | 文档权限、上传归属 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_document_upload_requires_upload_permission`、`test_document_delete_retry_permissions`、`test_upload_records_current_user`，断言：

1. viewer 上传/删除/重试 → 403；
2. operator/admin → 200；
3. 只有 `document:upload` 没有 `knowledge:read` 的角色在分配阶段被 400（引用 role-plan 测试）；
4. 上传成功后 `uploaded_by` 为当前用户 id；
5. 文档不属于该 kb 时返回 404/业务错误，不越权删除。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_knowledge_rbac.py -k "document" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

分别增加 `document:upload/delete/retry`；保留上传接口的 `get_current_user` 与 `uploaded_by`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_knowledge_rbac.py -k "document" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`知识库文档接口接入权限`

---

## Task 5: 分段读/写接口

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 修改 | `src/modules/knowledge/api.py` | 分段接口 |
| 测试 | `test/test_knowledge_rbac.py` | 分段权限 |

**步骤**

- [ ] **Step 1: 写失败测试**

添加测试 `test_segment_read_matrix`、`test_segment_write_matrix`，断言：

1. viewer 分段列表 → 200（segment:read）；
2. viewer 编辑/删除分段 → 403；
3. operator/admin → 200；
4. 只有 `knowledge:read` 没有 `segment:read` 的角色不能看分段；
5. 分段不属于该 kb 时返回 404/业务错误。

- [ ] **Step 2: 运行测试确认失败**

运行：`pytest test/test_knowledge_rbac.py -k "segment" -v`  
预期：FAIL。

- [ ] **Step 3: 接入依赖**

列表接口增加 `segment:read`；更新/删除增加 `segment:update/delete`。

- [ ] **Step 4: 运行测试确认通过**

运行：`pytest test/test_knowledge_rbac.py -k "segment" -v`  
预期：PASS。

- [ ] **Step 5: 提交**

提交信息：`知识库分段接口接入权限`

---

## Task 6: 全矩阵与回归

**文件**

| 操作 | 路径 | 说明 |
|---|---|---|
| 测试 | `test/test_knowledge_rbac.py` | 15 接口矩阵 |

**步骤**

- [ ] **Step 1: 写参数化矩阵测试**

覆盖 15 个接口 × admin/operator/viewer/no-role/anonymous。

- [ ] **Step 2: 运行确认失败**

运行：`pytest test/test_knowledge_rbac.py -k "matrix" -v`

- [ ] **Step 3: 修正遗漏**

只修正依赖。

- [ ] **Step 4: 运行模块测试**

运行：`pytest test/test_knowledge_rbac.py -v`  
预期：全部 PASS；现有上传/分段/检索测试不回归（MinIO 可用时）。

- [ ] **Step 5: 提交**

提交信息：`知识库权限矩阵测试`

---

## 验收清单

- [ ] 15 个接口全部接入权限码；
- [ ] viewer 知识库/分段只读；
- [ ] viewer 文档写/配置/检索测试 403；
- [ ] operator 全量；
- [ ] 上传 `uploaded_by` 正确；
- [ ] 分段与知识库权限不混用；
- [ ] 401/403/404 顺序正确；
- [ ] 现有知识库/文档/分段测试不回归。

## 风险与备注

| 风险 | 缓解 |
|---|---|
| 分段误用 knowledge:read | 单独 `segment:read` 并测试 |
| 上传丢失当前用户 | 保留 `get_current_user` 与 `uploaded_by` |
| MinIO 不可用导致上传测试失败 | 测试环境使用 mock 或跳过并标注 |
| operator 被误限 | V3 矩阵明确 operator 全部知识库权限 |
