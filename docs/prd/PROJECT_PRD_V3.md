# 辰光 Agent 平台产品需求文档 V3

## 项目说明书 + RBAC 权限体系（合并版）

> **文档版本**：V3.0  
> **文档状态**：待用户评审  
> **合并日期**：2026-12-02  
> **基线文档**：[docs/PROJECT_SPEC.md](../PROJECT_SPEC.md)（V1） + [docs/prd/PROJECT_PRD_V2.md](./PROJECT_PRD_V2.md)（V2）  
> **文档定位**：V1 项目说明书与 V2 RBAC 需求的完整合并稿，作为后续开发、测试、评审的统一基线。  
> **保留说明**：V1（`docs/PROJECT_SPEC.md`）与 V2（`docs/prd/PROJECT_PRD_V2.md`）原文件保留，不删除、不覆盖，作为历史版本。

---

## 0. 文档说明

### 0.1 版本关系

| 版本 | 文件 | 定位 | 状态 |
|---|---|---|---|
| V1 | `docs/PROJECT_SPEC.md` | 项目说明书：架构、目录、数据模型、开发规范、环境、依赖、变更记录 | 保留，作为历史基线 |
| V2 | `docs/prd/PROJECT_PRD_V2.md` | RBAC 权限体系补齐：权限模型、鉴权链路、前端控制、迁移、验收 | 已终审，保留 |
| V3 | `docs/prd/PROJECT_PRD_V3.md` | V1 + V2 合并稿，修正 V1 中已过时的状态描述 | 本文件，待用户评审 |

### 0.2 合并原则

1. **V1 为骨架**：项目定位、目录结构、后端/前端架构、数据模型、开发规范、环境搭建、依赖清单、API 规范、设计文档索引、变更记录全部保留。
2. **V2 为 RBAC 主体**：V2 的权限模型、权限目录、角色矩阵、后端鉴权、前端控制、迁移、验收、风险、决策、自动审核记录完整纳入第 6 章，章节号重排为 `6.x`。
3. **以当前代码修正 V1 状态**：V1 中“业务模块待实现”“MySQL/Redis”等描述已与当前代码不一致，V3 按实际代码修正。
4. **RBAC 冲突以 V2 决策为准**：V1 中“RBAC ✅ 已实现”的表述与事实不符，V3 修正为“数据模型与 CRUD 已实现，鉴权链路按第 6 章补齐”。
5. **不修改历史文件**：V1 与 V2 保持原样；V3 是独立完整文档，不依赖读者来回跳转。

### 0.3 本次合并的关键修正

| 项目 | V1 原描述 | V3 修正 |
|---|---|---|
| RBAC 状态 | “RBAC 模块 ✅ 已实现” | 数据模型、M:N 关联、用户/角色/权限 CRUD ✅；接口鉴权、登录下发权限、前端控制 ⏳ 按第 6 章实现 |
| 业务模块状态 | Agent/模型/Prompt/知识库/工具 ❌ 待实现 | Provider/Model/Prompt/Knowledge/Tool/Agent 的基础 CRUD ✅ 已实现；对话/统计/系统扩展仍 ❌ |
| 本地开发 | MySQL + Redis | 当前默认 SQLite（`chenguang.db`）+ fakeredis；Docker MySQL/Redis/MinIO 为可选 |
| 权限码 | `agent:*`、`model:*` 等通配码 | 52 个细粒度权限码 + 8 个预留码 |
| 接口鉴权 | 仅 `/users/me`、知识库上传使用登录校验 | 70 个业务接口登录 + 权限双校验 |
| 登录响应 | 仅 token | token + user + roles + permissions |
| 新建用户 | 不要求角色 | 必须至少一个角色，创建与角色绑定同事务 |
| 权限管理页 | 完整 CRUD | 只读目录，仅编辑名称/描述；新增/删除接口移除 |
| 401/403 | 统一 HTTP 200 + 业务码 | 401/403 使用 HTTP 状态 + 响应体 code；400/409 仍为 HTTP 200 + 业务码 |
| 前端守卫 | 仅判断 token | 登录 + 路由权限 + 菜单过滤 + 按钮控制 + 403 |

### 0.4 阅读指引

| 读者 | 建议阅读顺序 |
|---|---|
| 新加入的开发者 | 第 1 章 → 第 2 章 → 第 3 章 → 第 4 章 |
| 后端开发（RBAC） | 第 3 章 → 第 5 章 → 6.4 → 6.5 → 6.7 → 6.8 |
| 前端开发（RBAC） | 第 4 章 → 6.6 → 7.2 |
| 测试 | 6.8 验收标准 → 6.5.3 接口映射 → 6.7 迁移 |
| 运维 / 部署 | 第 8 章 → 第 9 章 → 6.9 风险 |
| 产品 / 项目管理 | 第 1 章 → 6.1-6.3 → 6.10 → 6.11 |

---

# 第一部分　项目说明书

## 1. 项目概述

### 1.1 项目定位

辰光 Agent 平台是一个**企业级 AI Agent 管理平台**，提供 Agent 全生命周期管理、知识库（RAG）管理、Prompt 工程、模型管理、工具编排、对话日志分析等能力。

平台目标是让企业内部能够统一管理大模型与 Agent：

- 统一接入多家模型供应商；
- 用 Prompt、知识库、工具编排 Agent 能力；
- 对 Agent 的版本、发布、运行、调用进行管理；
- 对用户、角色、权限进行企业级治理；
- 为后续的对话分析、成本统计、效果评估提供数据基础。

### 1.2 技术架构

| 层 | 技术 | 说明 |
|---|---|---|
| 前端 | React 19 + TypeScript + Vite | 单页应用，Shadcn UI + Tailwind CSS v4 |
| 后端 | Python 3.13 + FastAPI（异步） | 按模块分层：model / schema / repository / service / api |
| ORM | SQLAlchemy 2.0 async | 异步会话、Repository 模式 |
| 数据库 | SQLite（本地默认）；MySQL（可选） | 当前 `config.py:DATABASE_URL` 默认 `sqlite+aiosqlite:///./chenguang.db`；Docker 可提供 MySQL |
| 缓存 | fakeredis（本地默认）；Redis（可选） | 验证码等短期数据；接口与 Redis 一致 |
| 对象存储 | MinIO | 知识库文档上传；启动时确保 bucket 存在 |
| 数据库迁移 | Alembic | 异步引擎，复用 `settings.DATABASE_URL` |
| 认证 | JWT（HS256） + captcha + bcrypt | Bearer Token；验证码存 Redis/fakeredis |
| 日志 | Loguru + LoggingMiddleware | 请求日志、业务日志、RBAC 审计日志 |

### 1.3 当前开发状态

> 说明：V1 的状态表已过时。下表按当前代码与 V3 需求修正。

| 层 | 模块 | 状态 | 说明 |
|---|---|---|---|
| 后端 | 认证 / 验证码 / JWT | ✅ 已实现 | 登录、验证码、token 校验 |
| 后端 | RBAC 数据模型与 CRUD | ✅ 已实现 | User / Role / Permission、两张 M:N 关联表、CRUD API |
| 后端 | RBAC 鉴权链路 | ⏳ 待实现 | 权限校验、登录下发身份、401/403、治理规则；见第 6 章 |
| 后端 | Provider / Model | ✅ 基础 CRUD | 供应商与模型管理、连接测试 |
| 后端 | Prompt | ✅ 基础 CRUD | 版本、发布、回滚 |
| 后端 | Knowledge / Document / Segment | ✅ 基础 CRUD | 文档上传、分段、检索测试、配置 |
| 后端 | Tool | ✅ 基础 CRUD | 注册、测试、启用/禁用 |
| 后端 | Agent | ✅ 基础 CRUD | 版本、发布、回滚、启动/停止 |
| 后端 | 对话日志 / 数据统计 / 工作台 | ❌ 未实现 | 前端页面存在；后端无 `/conversations`、`/analytics`、`/dashboard` 路由 |
| 后端 | API Key / 审计 / 告警 / 系统配置 | ❌ 未实现 | 前端页面存在；后端无对应路由 |
| 前端 | 页面 UI | ✅ 已实现 | `app/src/pages/<module>/` |
| 前端 | 认证 / 系统管理 / 业务模块 API 对接 | 🟡 部分完成 | 认证、用户/角色/权限、Agent/Prompt/Knowledge/Tool 等已部分对接 |
| 前端 | RBAC 菜单 / 路由 / 按钮 / 403 | ⏳ 待实现 | 见 6.6 |
| 前端 | Mock 数据 | ✅ 部分模块 | 取决于 `VITE_USE_MOCK`；当前 `.env.local` 为 `false` |
| 测试 | 后端 pytest | ✅ 基础测试 | `test/`，JWT、密码、异步、文件上传 |
| 测试 | 前端测试 | ❌ 未配置 | Vitest / Jest 尚未引入 |

### 1.4 核心能力地图

| 能力 | 后端 | 前端 | 当前结论 |
|---|---|---|---|
| Agent 全生命周期 | ✅ CRUD、版本、发布、回滚、启停 | ✅ 列表/创建/详情/版本/监控/测试页面 | 基础可用；鉴权待补 |
| 模型与供应商 | ✅ CRUD、供应商连接测试 | ✅ 列表/创建/供应商/测试页面 | 基础可用；鉴权待补 |
| Prompt 工程 | ✅ CRUD、版本、发布、回滚 | ✅ 列表/创建/版本页面 | 基础可用；鉴权待补 |
| 知识库 RAG | ✅ CRUD、配置、文档上传、分段、检索测试 | ✅ 列表/创建/详情/文档/分段/测试页面 | 基础可用；鉴权待补 |
| 工具编排 | ✅ CRUD、测试、启用/禁用 | ✅ 列表/创建/详情页面 | 基础可用；鉴权待补 |
| 对话日志 | ❌ 无后端接口 | ✅ 页面（依赖 Mock 或未实现接口） | 待后端实现 |
| 数据统计 / 工作台 | ❌ 无后端接口 | ✅ 页面（依赖 Mock 或未实现接口） | 待后端实现 |
| 系统管理 | ✅ 用户/角色/权限 CRUD | ✅ 用户/角色/权限页面 | RBAC 执行链路待补 |
| API Key / 审计 / 告警 / 系统配置 | ❌ 无后端接口 | ✅ 页面 | 后续版本 |
| RBAC 权限体系 | 🟡 数据与 CRUD，缺鉴权 | ⏳ 待实现 | 本 V3 的核心补齐内容 |

### 1.5 版本演进

| 版本 | 主题 | 关键产出 |
|---|---|---|
| V1 | 项目初始化与 RBAC 基础数据 | 项目说明书、三表模型、用户/角色/权限 CRUD、前端页面与 Mock |
| V2 | RBAC 权限体系补齐 | 52+8 权限目录、后端鉴权、前端权限控制、迁移与验收 |
| V3 | 合并与基线化 | V1 + V2 完整合并稿；修正过时状态；作为后续开发统一基线 |

---

## 2. 目录结构

```text
chenguang-agent-platform/
├── .env / .env.example              # 后端环境变量
├── alembic.ini                      # Alembic 配置
├── alembic/
│   ├── env.py                       # 迁移环境（异步引擎）
│   └── versions/                    # 迁移版本文件
├── requirements.txt                 # Python 依赖
├── start.bat                        # 一键启动（必须保持 GBK + CRLF）
├── bootstrap_db.py                  # 数据库引导：建库/迁移/损坏时备份重建
├── init_data.py                     # 演示数据（幂等）
├── wait_ready.py                    # 启动等待脚本
├── docker/
│   └── docker-compose.yaml          # 可选：MySQL / Redis / MinIO
├── test/                            # pytest 测试
│   ├── test_jwt.py
│   ├── test_password.py
│   ├── test_async_sample.py
│   ├── test_file_uploader.py
│   └── test_sample.py
├── docs/
│   ├── PROJECT_SPEC.md              # V1 项目说明书（保留）
│   ├── prd/
│   │   ├── PROJECT_PRD_V2.md        # V2 RBAC 需求（保留）
│   │   └── PROJECT_PRD_V3.md        # V3 合并稿（本文件）
│   ├── design/ui/
│   │   └── ChenguangAgentDesign.md  # 设计系统说明
│   ├── ui/                          # 静态 UI 原型 HTML
│   ├── openapi.json
│   └── 全模块更新后crud.json
├── src/                             # ===== 后端源码 =====
│   ├── main.py                      # FastAPI 入口：lifespan / CORS / 路由 / 异常
│   ├── core/
│   │   ├── config.py                # pydantic-settings；DATABASE_URL
│   │   ├── base_model.py            # ORM 基类：id + created_at + updated_at
│   │   ├── base_repository.py       # 通用 Repository（CRUD + 分页搜索）
│   │   ├── base_schema.py           # ResponseSchema + PageResult
│   │   ├── deps.py                  # get_current_user / PageParams
│   │   ├── exceptions.py            # BizException + 全局异常处理器
│   │   └── logger.py                # Loguru 配置
│   ├── infra/
│   │   ├── database.py              # SQLAlchemy 异步引擎 + 会话工厂
│   │   ├── redis_cache.py           # fakeredis / Redis 异步客户端
│   │   └── minio_client.py          # MinIO 客户端与文件上传/下载/删除
│   ├── middlewares/
│   │   └── logging.py               # 请求日志中间件
│   ├── modules/
│   │   ├── auth/                    # 登录
│   │   ├── captcha/                 # 图片验证码
│   │   ├── user/                    # 用户
│   │   ├── role/                    # 角色
│   │   ├── permission/              # 权限
│   │   ├── provider/                # 模型供应商
│   │   ├── model/                   # 大模型
│   │   ├── prompt/                  # Prompt 与版本
│   │   ├── knowledge/               # 知识库 / 文档 / 分段
│   │   ├── tool/                    # 工具
│   │   └── agent/                   # Agent 与版本
│   └── utils/
│       ├── jwt_utils.py             # JWT 编解码
│       └── password_utils.py        # bcrypt 密码加密
└── app/                             # ===== 前端源码 =====
    ├── .env / .env.local            # VITE_USE_MOCK / VITE_API_BASE
    ├── package.json
    ├── src/
    │   ├── main.tsx                 # 入口
    │   ├── App.tsx                  # 路由定义
    │   ├── layouts/
    │   │   └── DashboardLayout.tsx  # 侧边栏 + 面包屑 + 内容区
    │   ├── pages/                   # 页面组件（按模块分目录）
    │   ├── components/ui/           # Shadcn UI 组件
    │   ├── services/                # 数据服务层
    │   │   ├── api/                 # 真实 API 实现
    │   │   ├── mock/                # Mock 实现
    │   │   └── types/               # TypeScript 类型
    │   └── hooks/                   # 自定义 Hooks
    └── docs/                        # 前端设计文档（00-10 + 使用指南）
```

补充说明：

- `start.bat` 必须保持 **GBK 编码 + CRLF 换行**，否则 CMD 解析会乱码或中断。
- 本地开发默认 SQLite + fakeredis，无需 Docker；`docker/docker-compose.yaml` 是可选的 MySQL/Redis/MinIO 真实服务。
- V1、V2 文档保留在 `docs/` 与 `docs/prd/` 中，V3 是新的统一基线。

---

## 3. 后端架构

### 3.1 启动入口

```bash
# 开发模式
uvicorn src.main:app --port 8080 --reload

# 一键启动（前后端 + 数据库引导）
start.bat
```

`create_app()` 负责：

1. 创建 FastAPI 实例（`APP_NAME`、`APP_DEBUG`、`lifespan`）；
2. 注册 `LoggingMiddleware`（请求耗时日志）；
3. 注册 CORS（允许 `http://localhost:3000`、`http://localhost:5173`）；
4. 注册全局异常处理器（`BizException`、未捕获异常）；
5. 注册各模块路由，统一前缀 `/api/v1`；
6. `lifespan` 启动时配置日志、确保 MinIO bucket，关闭时释放数据库连接池。

健康检查：`GET /health` → `{"status":"ok"}`。

### 3.2 API 路由总览

| 前缀 | 模块 | 关键接口 | 鉴权要求 |
|---|---|---|---|
| `/api/v1/auth` | 认证 | `POST /login`、`GET /me`（新增） | 公开 / 仅登录 |
| `/api/v1/captcha` | 验证码 | `GET /`、`POST /` | 公开 |
| `/api/v1/users` | 用户 | CRUD、`/search`、`/me`、`/{id}/roles` | 权限 / 部分仅登录 |
| `/api/v1/roles` | 角色 | CRUD、`/search`、`/{id}/permissions` | 权限 |
| `/api/v1/permissions` | 权限 | 列表、搜索、详情、更新 | 权限 |
| `/api/v1/providers` | 模型供应商 | CRUD、`/{id}/test` | 权限 |
| `/api/v1/models` | 模型 | CRUD | 权限 |
| `/api/v1/prompts` | Prompt | CRUD、版本、发布、回滚 | 权限 |
| `/api/v1/knowledge-bases` | 知识库 | CRUD、配置、文档、分段、检索测试 | 权限 |
| `/api/v1/tools` | 工具 | CRUD、测试、启用/禁用 | 权限 |
| `/api/v1/agents` | Agent | CRUD、启停、发布、版本、回滚 | 权限 |
| `/health` | 健康检查 | `GET /` | 公开 |

> 完整接口与权限码映射见 6.5.3。计数口径：70 个需权限接口 + 3 个公开接口 + 2 个仅登录接口（`/users/me`、`/auth/me`），不含应用级 `/health`。

### 3.3 分层架构

每个业务模块统一五件套：

```text
modules/<module_name>/
├── api.py          # 路由层：接收请求 → 调用 Service → 封装 ResponseSchema
├── service.py      # 业务层：业务逻辑 + 校验 → 调用 Repository
├── repository.py   # 数据层：继承 BaseRepository，提供特定查询
├── model.py        # ORM 模型：继承 BaseModel
└── schema.py       # Pydantic：Create / Update / Read
```

依赖注入链：

```text
API 层 ← Depends(get_xxx_service)
  └── Service ← __init__(db: AsyncSession)
        └── Repository ← __init__(Model, db)
              └── BaseRepository（通用 CRUD + 分页搜索）
```

RBAC 依赖链（V3 新增）：

```text
路由处理函数
  ├── Depends(get_current_user)        # 登录校验
  └── Depends(require_permission("x")) # 权限校验（或等价依赖）
```

### 3.4 核心基类

**BaseModel**（`src/core/base_model.py`）：

- 所有 ORM 模型继承 `BaseModel`；
- 自带 `id`（BigInteger，SQLite 下使用 Integer 变体以支持自增）、`created_at`、`updated_at`；
- 时间字段由数据库 `server_default=func.now()` / `onupdate` 维护。

**BaseRepository**（`src/core/base_repository.py`）：

- 泛型 `BaseRepository[T]`，T 为 `BaseModel` 子类；
- 提供 `get_by_id`、`get_all`、`create`、`update`、`delete`、`delete_by_id`；
- `get_page(offset, limit, keyword, search_fields)`：通用分页 + 模糊搜索。

**ResponseSchema / PageResult**（`src/core/base_schema.py`）：

```python
class ResponseSchema(BaseModel, Generic[T]):
    code: int = 200
    message: str = "success"
    data: Optional[T] = None

class PageResult(BaseModel, Generic[T]):
    items: list[T] = []
    total: int = 0
    page: int = 1
    page_size: int = 20
```

### 3.5 认证与鉴权机制

#### 3.5.1 登录流程

1. 前端提交 `{username, password, captcha_key, captcha_code}` 到 `POST /api/v1/auth/login`；
2. 后端校验验证码（Redis/fakeredis，5 分钟过期）；
3. 查询用户、校验 `is_active`、bcrypt 校验密码；
4. 更新 `last_login`；
5. 生成 JWT（HS256，30 分钟）；
6. **V3 要求**：登录响应同时返回 `user`、`roles`、`permissions`（见 6.5.4）。

#### 3.5.2 接口登录校验

- `Depends(get_current_user)` 从 `Authorization: Bearer <token>` 提取 token；
- 解码 JWT 获取 `user_id`；
- 查询用户（含角色、权限预加载）；
- token 无效/过期/用户不存在/用户禁用 → HTTP 401。

#### 3.5.3 接口权限校验

- 每个受保护接口声明所需权限码；
- 有效权限 = 所有角色权限并集；`is_superuser=true` 时绕过；
- 无权限 → HTTP 403；
- 详细规则见 6.5。

#### 3.5.4 安全约束

- **不得**在日志中输出 token、密码、验证码明文；
- 现有 `deps.py` 的 token `print` 与 `auth/service.py` 的 token `logger.info` 必须在实现 V3 时移除；
- 前端隐藏按钮不能替代后端校验。

### 3.6 数据库模型关系

```text
Users ──M:N──> Roles ──M:N──> Permissions
       (user_roles)     (role_permissions)

ModelProvider 1 ──N LLMModel
KnowledgeBase 1 ──N Document 1 ──N Segment
Prompt 1 ──N PromptVersion
Agent 1 ──N AgentVersion
Agent N ──1 LLMModel（可空）
```

- `user_roles`：复合主键 `user_id + role_id`；
- `role_permissions`：复合主键 `role_id + permission_id`；
- 用户、角色、权限关系使用 `lazy="selectin"` 立即加载；
- 业务模块的 `created_by` / `uploaded_by` 字段只用于展示，本期不做数据范围隔离。

### 3.7 配置管理

`src/core/config.py` 使用 `pydantic-settings`，从 `.env` 读取：

| 配置 | 说明 |
|---|---|
| `APP_NAME` / `APP_ENV` / `APP_DEBUG` | 应用名称、环境、调试 |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | MySQL 连接参数（当前 `DATABASE_URL` 默认返回 SQLite） |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` / `REDIS_DB` | Redis 连接参数（当前默认 fakeredis） |
| `MINIO_ENDPOINT` / `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` / `MINIO_BUCKET` / `MINIO_SECURE` | MinIO |
| `LOG_LEVEL` / `LOG_DIR` | 日志 |

当前 `DATABASE_URL` 属性返回：

```text
sqlite+aiosqlite:///./chenguang.db
```

> 若切换到 MySQL，需要修改 `config.py:DATABASE_URL` 并安装 `asyncmy`；V1 中“自动拼接 MySQL 连接串”的描述不再代表当前默认行为。

### 3.8 数据库迁移（Alembic）

```bash
# 生成迁移脚本
alembic revision --autogenerate -m "描述本次变更"

# 执行迁移
alembic upgrade head

# 回滚
alembic downgrade -1
```

- `alembic/env.py` 已配置异步引擎，复用 `settings.DATABASE_URL`；
- `bootstrap_db.py` 负责本地数据库引导：
  - 数据库不存在 → 建表 + `init_data.py` + `alembic stamp head`；
  - 缺少迁移版本表 → 标记或重建；
  - 迁移落后 → `alembic upgrade head`；
  - 迁移失败 → 备份旧库后重建。
- RBAC 新增字段与数据迁移见 6.7。

### 3.9 业务模块实现现状

| 模块 | ORM 表 | 接口数 | 已实现能力 | 备注 |
|---|---|---|---|---|
| Provider | `model_providers` | 6 | CRUD、连接测试 | 供应商密钥字段 `api_key` |
| Model | `models` | 5 | CRUD | 关联供应商；能力标签、上下文、价格 |
| Prompt | `prompts` / `prompt_versions` | 8 | CRUD、版本、发布、回滚 | 版本快照 |
| Knowledge | `knowledge_bases` / `documents` / `segments` | 15 | CRUD、配置、上传、分段、重试、检索测试 | 文档存 MinIO |
| Tool | `tools` | 8 | CRUD、测试、启用/禁用 | JSON 配置 + Function Calling 定义 |
| Agent | `agents` / `agent_versions` | 10 | CRUD、启停、发布、回滚、版本 | JSON 配置；关联模型 |
| User / Role / Permission | `users` / `roles` / `permissions` / 两张关联表 | 21（V3 目标 19） | RBAC 数据与 CRUD | 鉴权链路待补；V3 移除权限新增/删除 2 个接口 |

> 接口数来自当前 `src/modules/*/api.py` 的 `@router` 声明；权限映射见 6.5.3。

### 3.10 统一响应与错误处理

正常响应：

```json
{
  "code": 200,
  "message": "success",
  "data": {}
}
```

分页响应：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "items": [],
    "total": 100,
    "page": 1,
    "page_size": 20
  }
}
```

业务异常（V1 现状）：

```python
raise BizException(code=10001, message="验证码不存在或已过期")
# 当前返回 HTTP 200 + {"code": 10001, "message": "...", "data": null}
```

V3 的 401/403 约定见 6.5.6：

- 认证失败 → HTTP 401 + code 401；
- 权限不足 → HTTP 403 + code 403；
- 其他业务规则错误（400/409）→ HTTP 200 + 业务码。

### 3.11 日志与审计

- `LoggingMiddleware` 记录请求方法、路径、耗时；
- Loguru 输出到 `logs/`；
- V3 要求增加 RBAC 审计日志：登录、用户/角色/权限变更、越权尝试（见 6.5.9）；
- 禁止记录密码、token、验证码明文；
- 完整审计查询页面与审计数据表列入后续版本。

---

## 4. 前端架构

### 4.1 技术栈

| 类别 | 技术 | 版本 |
|---|---|---|
| 框架 | React + TypeScript | React 19, TS 5.9 |
| 构建 | Vite | 7.x |
| 路由 | React Router | v7 |
| UI 组件库 | Shadcn UI (Radix UI) | 最新 |
| 样式 | Tailwind CSS | v4 |
| 图标 | Lucide React | 最新 |
| 状态管理 | React useState / Context | 无全局状态库 |
| HTTP 客户端 | 原生 fetch 封装 | `apiClient` |

### 4.2 启动方式

```bash
cd app
npm install
npm run dev          # 默认按 VITE_USE_MOCK 决定 Mock/真实 API

# 连接真实后端
VITE_USE_MOCK=false VITE_API_BASE=http://localhost:8080/api/v1 npm run dev
```

当前 `app/.env.local`：

```env
VITE_USE_MOCK=false
VITE_API_BASE=http://localhost:8080/api/v1
```

`services/config.ts`：

- `USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'`（只有显式 `'false'` 才关闭 Mock）；
- `API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080/api'`。

> 注意：V1 文档中的 `VITE_API_BASE=http://localhost:8080/api` 是默认值；当前 `.env.local` 已改为 `/api/v1`。

### 4.3 路由结构

```text
/login                          → Login（独立页面，无侧边栏）
/                               → DashboardLayout（AuthGuard 包裹）
  ├── /                         → Dashboard（工作台）
  ├── /profile                  → Profile（个人信息）
  ├── /settings                 → Settings（个人设置）
  ├── /403                      → 403 无权限页（V3 新增）
  ├── /agents                   → AgentList
  ├── /agents/create            → AgentCreate
  ├── /agents/:id               → AgentDetail
  ├── /agents/:id/edit          → AgentCreate（复用）
  ├── /agents/:id/test          → AgentTest
  ├── /agents/:id/versions      → AgentVersions
  ├── /agents/:id/monitor       → AgentMonitor
  ├── /models                   → ModelList
  ├── /models/create            → ModelCreate
  ├── /models/:id/edit          → ModelCreate
  ├── /models/:id/test          → ModelTest
  ├── /models/providers         → ModelProviders
  ├── /prompts                  → PromptList
  ├── /prompts/create           → PromptCreate
  ├── /prompts/:id/edit         → PromptCreate
  ├── /prompts/:id/versions     → PromptVersions
  ├── /knowledge                → KnowledgeList
  ├── /knowledge/create         → KnowledgeCreate
  ├── /knowledge/:id            → KnowledgeDetail
  ├── /knowledge/:id/documents  → KnowledgeDocuments
  ├── /knowledge/:id/segments   → KnowledgeSegments
  ├── /knowledge/:id/test       → KnowledgeTest
  ├── /tools                    → ToolList
  ├── /tools/create             → ToolCreate
  ├── /tools/:id                → ToolDetail
  ├── /conversations            → ConversationList
  ├── /conversations/:id        → ConversationDetail
  ├── /analytics                → AnalyticsUsage
  ├── /analytics/costs          → AnalyticsCosts
  ├── /analytics/evaluation     → AnalyticsEvaluation
  ├── /system/users             → SystemUsers
  ├── /system/roles             → SystemRoles
  ├── /system/permissions       → SystemPermissions
  ├── /system/api-keys          → SystemApiKeys
  ├── /system/audit             → SystemAudit
  ├── /system/alerts            → SystemAlerts
  └── /system/settings          → SystemSettings
```

V3 为每个路由声明所需权限，完整映射见 6.6.6。

### 4.4 数据服务层

核心设计：**Mock / API 无缝切换**。

```text
app/src/services/
├── config.ts              # USE_MOCK / API_BASE
├── auth.ts                # export const authService = USE_MOCK ? mock : api
├── agent.ts               # 同上模式
├── model.ts
├── prompt.ts
├── knowledge.ts
├── tool.ts
├── conversation.ts
├── analytics.ts
├── dashboard.ts
├── system.ts
├── types/                 # TypeScript 类型
├── mock/                  # Mock 实现（内存数据 + 模拟延迟）
└── api/                   # 真实 API 实现（调用 apiClient）
```

切换原理：

```typescript
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
export const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080/api'

import { mockAgentService } from './mock/agent'
import { apiAgentService } from './api/agent'
export const agentService = USE_MOCK ? mockAgentService : apiAgentService
```

页面统一调用：

```typescript
import { agentService } from '@/services/agent'
const data = await agentService.getAgentList({ page: 1, pageSize: 20 })
```

### 4.5 API 客户端

`services/api/client.ts`：

- 原生 `fetch` 封装，支持 `get` / `post` / `put` / `delete`；
- GET 自动拼接 query params；
- 自动解析响应 `data` 字段；
- 自动注入 `Authorization: Bearer <token>`；
- **V3 要求**：
  - HTTP 401 → 清除 token 与身份，跳转 `/login`，记录回跳地址；
  - HTTP 403 → 抛专用错误，**不退出登录**，提示无权限并刷新身份；
  - 业务码 != 200/0 → 抛业务错误；
- Token 管理：

```typescript
import { tokenStorage } from '@/services/api/client'
tokenStorage.set(token)
tokenStorage.get()
tokenStorage.remove()
```

### 4.6 认证与权限状态

V3 新增/明确：

| 要求 | 说明 |
|---|---|
| 登录即存身份 | 登录成功后保存 `user`、`roles`、`permissions` |
| 刷新恢复 | 页面刷新调用 `GET /auth/me`；恢复期间显示加载态 |
| 权限判断 | `hasPermission(code)`、`hasAnyPermission(codes)`、`hasAllPermissions(codes)` |
| 状态方案 | React Context 或轻量状态方案，不强制引入全局状态库 |
| 禁止角色名判断 | 不写 `role === 'admin'`；一律用权限码 |
| 退出清理 | 清除 token、身份、权限，跳转登录页 |
| 403 刷新 | 收到 403 时重新拉取 `/auth/me`，修正过期菜单 |

### 4.7 主布局与菜单权限

- 左侧固定侧边栏：工作台、Agent、模型、Prompt、知识库、工具、对话日志、数据统计、系统管理；
- 顶部面包屑；
- 右上角用户菜单（个人资料 / 账户设置 / 退出）；
- **V3 要求**：
  - 用户名、邮箱、头像从认证状态读取，不再写死“管理员”；
  - 菜单按权限过滤；
  - 系统管理分组在子项全部无权限时整体隐藏；
  - 无权限按钮不渲染。

### 4.8 页面组件结构

每个模块的页面位于 `app/src/pages/<module>/`，通过 `index.ts` 统一导出：

```typescript
// pages/agent/index.ts
export { default as AgentList } from './List'
export { default as AgentCreate } from './Create'
export { default as AgentDetail } from './Detail'
```

页面通用模式：

1. `useState` 管理本地状态；
2. `useEffect` 调用 service 加载数据；
3. Shadcn UI 组件（Card、Table、Badge、Button 等）；
4. 列表页支持搜索、筛选、分页；
5. 详情页支持编辑、删除确认；
6. V3 增加权限判断与 403 处理。

### 4.9 403 页面与错误处理

| 场景 | 行为 |
|---|---|
| 未登录 | 跳转 `/login`，记录回跳地址 |
| 已登录但无路由权限 | 渲染 `/403`，不退出登录 |
| 身份加载中 | 全屏加载态，避免菜单闪烁 |
| 401 | 清 token 与身份，跳登录 |
| 403 | 不退出登录；提示无权限；刷新身份 |
| 403 页面内容 | 页面名称、缺失权限、返回工作台 |

### 4.10 Mock 模式

- `VITE_USE_MOCK=true` 可用于纯前端开发；
- Mock 登录默认返回 admin 身份与全部权限；
- Mock 权限判断必须走同一套 `hasPermission`；
- Mock 角色/权限数据必须使用 52+8 的 60 个目录码，禁止 `*`、`agent:write` 等目录外码；
- Mock 模式不得用于安全验收；验收必须 `VITE_USE_MOCK=false`。

### 4.11 页面改造清单

| 页面 / 文件 | 改造要求 |
|---|---|
| `app/src/layouts/DashboardLayout.tsx` | 动态身份；菜单按权限过滤；系统管理分组显隐 |
| `app/src/components/AuthGuard.tsx` | 身份加载态；路由级权限守卫 |
| `app/src/App.tsx` | 每个路由声明权限；新增 `/403` |
| `app/src/services/api/client.ts` | 区分 401/403；401 清 token；403 不退出 |
| `app/src/services/auth.ts` / `api/auth.ts` | 保存身份；`getMe()`；退出清理；Mock 权限 |
| `app/src/pages/Login.tsx` | 登录后回跳；保存身份 |
| `app/src/pages/system/Users.tsx` | 创建用户角色必选；列表展示角色；分配角色；自己不可删除 |
| `app/src/pages/system/Roles.tsx` | 系统角色标识；系统角色删除禁用；admin 权限只读；分配权限分组 |
| `app/src/pages/system/Permissions.tsx` | 只读目录；编辑名称/描述；移除新增/删除；模块筛选 |
| 所有业务页面 | 按 6.6.4 隐藏无权限按钮；捕获 403；不硬编码角色名 |
| 新增 `app/src/pages/Forbidden.tsx` | 403 页面 |
| 新增 `app/src/components/PermissionGuard.tsx` | 路由级权限守卫 |

---

## 5. 数据模型速查

### 5.1 RBAC ORM 模型

| 表名 | 模型类 | 关键字段 |
|---|---|---|
| `users` | `User` | `username`、`email`、`hashed_password`、`is_active`、`is_superuser`、`last_login`、`roles(M:N)` |
| `roles` | `Role` | `code`、`name`、`description`、`is_system`（V3 新增）、`permissions(M:N)` |
| `permissions` | `Permission` | `code`、`name`、`description`、`module`（V3 新增）、`is_system`（V3 新增） |
| `user_roles` | 关联表 | `user_id`、`role_id`（复合主键） |
| `role_permissions` | 关联表 | `role_id`、`permission_id`（复合主键） |

V3 字段说明：

- `roles.is_system`：系统内置角色（admin/operator/viewer）为 `true`，不可删除、code 不可改；
- `permissions.module`：权限所属模块，用于分组展示与筛选；
- `permissions.is_system`：本期全部为 `true`；权限新增/删除接口已移除。

### 5.2 业务 ORM 模型

| 表名 | 模型类 | 关键字段 |
|---|---|---|
| `model_providers` | `ModelProvider` | `name`、`type`、`status`、`endpoint`、`api_key`、`description` |
| `models` | `LLMModel` | `name`、`model_id`、`provider_id`、`capabilities`、`context_length`、`status`、`input_price`、`output_price`、`currency`、`is_default`、`description` |
| `prompts` | `Prompt` | `name`、`description`、`category`、`tags(JSON)`、`content`、`variables(JSON)`、`version`、`status`、`created_by` |
| `prompt_versions` | `PromptVersion` | `prompt_id`、`version`、`content`、`changelog`、`is_current`、`published_by`、`published_at` |
| `knowledge_bases` | `KnowledgeBase` | `name`、`description`、`status`、`document_count`、`segment_count`、`embedding_model`、`chunk_method`、`chunk_size`、`chunk_overlap`、`retrieval_strategy`、`top_k`、`similarity_threshold`、`created_by` |
| `documents` | `Document` | `knowledge_base_id`、`file_name`、`file_type`、`file_size`、`minio_path`、`status`、`segment_count`、`word_count`、`error_message`、`uploaded_by`、`processed_at` |
| `segments` | `Segment` | `knowledge_base_id`、`document_id`、`position`、`content`、`word_count`、`token_count`、`hit_count` |
| `tools` | `Tool` | `name`、`description`、`type`、`status`、`config(JSON)`、`function_definition(JSON)`、`call_count_7d`、`success_rate`、`avg_latency`、`created_by` |
| `agents` | `Agent` | `name`、`description`、`type`、`status`、`model_id`、`config(JSON)`、`success_rate`、`call_count_7d`、`version`、`created_by` |
| `agent_versions` | `AgentVersion` | `agent_id`、`version`、`config(JSON)`、`changelog`、`is_current`、`published_by`、`published_at` |

### 5.3 前端类型定义

| 类型文件 | 核心类型 |
|---|---|
| `types/common.ts` | `ApiResponse`、`PaginatedResponse`、`PaginationParams` |
| `types/agent.ts` | `Agent`、`AgentConfig`、`AgentVersion`、`AgentStats` |
| `types/model.ts` | `Model`、`ModelProvider`、`ModelCapability` |
| `types/prompt.ts` | `Prompt`、`PromptVariable`、`PromptVersion` |
| `types/knowledge.ts` | `KnowledgeBase`、`Document`、`Segment`、`RetrievalResult` |
| `types/tool.ts` | `Tool`、`ToolDetail`、`HttpApiConfig`、`FunctionDefinition` |
| `types/conversation.ts` | `Conversation`、`ConversationTurn`、`TurnTrace` |
| `types/analytics.ts` | `AnalyticsOverview`、`DailyStats`、`CostAnalysis`、`Evaluation` |
| `types/dashboard.ts` | `DashboardStats`、`TrendData`、`AgentRanking`、`Alert` |
| `types/system.ts` | `User`、`Role`、`Permission`、`ApiKey`、`AuditLog`、`AlertRule` |

### 5.4 业务实体字段速查

**Agent**：`id`、`name`、`description`、`type`（conversation/tool/analysis/creative/workflow）、`status`（active/inactive/error/draft）、`modelId`、`config`、`successRate`、`callCount7d`、`version`、`createdBy`。

**AgentConfig**：`model`、`prompt`、`rag`、`tools`、`advanced`（欢迎语/建议问题/超时）。

**Model**：`id`、`name`、`modelId`、`providerId`、`capabilities[]`、`contextLength`、`status`、`inputPrice`、`outputPrice`、`callCount7d`、`isDefault`。

**Prompt**：`id`、`name`、`description`、`category`、`tags[]`、`content`、`variables[]`、`version`、`status`、`usageCount`。

**KnowledgeBase**：`id`、`name`、`description`、`status`、`documentCount`、`segmentCount`、`vectorCount`、`storageSize`、`embeddingModel`、分段/检索配置。

**Tool**：`id`、`name`、`description`、`type`（builtin/http_api/custom_function）、`status`、`callCount7d`、`successRate`、`avgLatency`、`config`、`functionDefinition`。

**Conversation**（前端预留）：`id`、`agentId`、`agentName`、`turnCount`、`totalTokens`、`totalCost`、`satisfaction`、`trace`。

**System**：`User`、`Role`、`Permission`、`ApiKey`、`AuditLog`、`AlertRule`、`SystemSettings`。

### 5.5 RBAC 数据模型增量

| 表 | 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|---|
| `roles` | `is_system` | Boolean | `false` | 系统内置角色；不可删除、code 不可改 |
| `permissions` | `module` | String(50) | 由 code 前缀派生 | 权限模块，用于分组 |
| `permissions` | `is_system` | Boolean | `true` | 本期全部为 `true`；权限删除接口已移除 |

保持不变：`users.is_superuser`、`users.is_active`、两张关联表；不增加 `data_scope`、`tenant_id`、`org_id`。

---

# 第二部分　RBAC 权限体系

## 6. RBAC 权限体系

> 本章来自 V2，并已并入 V3 的统一编号。它是 V3 的核心增量需求。

### 6.1 背景与现状

V1 将 RBAC 标记为“✅ 已实现”，但实际实现的是**数据模型和后台 CRUD**，并未完成**鉴权闭环**：

- 管理员可以创建用户、角色，给角色分配权限；
- 但新建用户登录后，系统没有检查他的角色和权限；
- 知道接口地址的人，即使不登录，也能直接调用用户管理、角色管理、Agent 管理等接口。

当前系统只有“权限数据的维护界面”，没有“权限数据的执行机制”。本章补齐从权限目录、接口鉴权、身份下发、前端控制到治理保护的完整链路。

**现状盘点**：

| 能力 | 当前状态 | 证据 |
|---|---|---|
| 用户/角色/权限三表及 M:N 关联 | ✅ 已有 | `src/modules/role/model.py`、`user/model.py`、`permission/model.py` |
| 用户/角色/权限 CRUD | ✅ 已有 | `src/modules/user/api.py`、`role/api.py`、`permission/api.py` |
| 登录、JWT、验证码 | ✅ 已有 | `src/modules/auth/service.py`、`src/core/deps.py` |
| 后端接口鉴权 | ❌ 几乎为零 | 仅 `/users/me` 与知识库上传使用 `get_current_user` |
| 登录返回角色/权限 | ❌ 未实现 | 登录只返回 `access_token` |
| 前端路由/菜单/按钮鉴权 | ❌ 未实现 | `AuthGuard` 只判断 token；菜单写死 |
| 401/403 区分 | ❌ 未实现 | `BizException` 统一 HTTP 200；前端只处理 HTTP 401 |
| 权限码可执行性 | ❌ 不可用 | 种子权限为 `agent:*`、`model:*` 等通配码 |
| 新建用户默认授权 | ❌ 无约束 | 创建用户不要求角色 |
| 角色/权限管理保护规则 | ❌ 无 | 可删除 admin 角色、正在使用的权限、自己、最后一个管理员 |
| 权限变更审计 | ❌ 无 | 仅有请求日志，无 RBAC 变更留痕 |

**核心矛盾**：权限数据已经存在，但权限数据没有执行。

### 6.2 目标与非目标

#### 6.2.1 目标

| 编号 | 目标 | 说明 |
|---|---|---|
| G1 | 所有业务接口默认拒绝匿名访问 | 白名单外未登录一律 401 |
| G2 | 所有业务接口按权限码校验 | 已登录但无权限一律 403 |
| G3 | 登录即下发身份与权限 | 登录响应和 `/auth/me` 返回 user、roles、permissions |
| G4 | 前端菜单/路由/按钮与权限一致 | 无权限入口不显示；直接访问 URL 进入 403 |
| G5 | 新建用户必须显式授权 | 创建时至少一个角色，前后端双重校验 |
| G6 | 权限变更即时生效 | 无需重新登录，下一次请求按最新权限判定 |
| G7 | 关键管理操作有保护规则 | 系统角色、最后超管、自己、越权授予均受保护 |
| G8 | 权限变更可追溯 | 关键 RBAC 操作写结构化日志 |

#### 6.2.2 成功标准

| 指标 | 目标值 |
|---|---|
| 需鉴权接口的权限码覆盖率 | 100%（70 个接口全部声明权限码） |
| 匿名可访问的业务接口 | 0 个（公开白名单除外） |
| 四类账号验收通过率 | admin / operator / viewer / 无角色全部符合矩阵 |
| 权限变更生效延迟 | ≤ 1 个请求 |
| 401/403 区分准确率 | 100%，403 不触发退出登录 |
| 新建用户无角色被创建 | 0 次 |
| 现有 admin 业务演示流程回归 | 0 回归（有意变更除外） |

#### 6.2.3 非目标

1. 不做数据行级权限（`data_scope`）。
2. 不做组织架构、部门、多租户。
3. 不做 SSO / LDAP / OAuth。
4. 不做 API Key 权限范围控制。
5. 不做字段级权限。
6. 不做审批流。
7. 不做完整审计数据表与审计页面。
8. 不做权限定时生效/有效期。
9. 不做前端实时推送权限变更。

#### 6.2.4 反目标

- 只在前端隐藏按钮，后端不校验。
- 把权限写死在 JWT 且不刷新。
- 每个页面按角色名判断。
- 超级管理员被锁死。
- 权限码与接口脱节。
- 破坏现有 admin 业务演示流程（有意变更除外：权限管理新增/删除入口下线；系统角色/自己/最后超管不可删除；认证/权限错误改为 HTTP 401/403）。

### 6.3 角色与场景

#### 6.3.1 角色定义

| 角色 | 类型 | 定位 | 默认权限范围 |
|---|---|---|---|
| 超级管理员（`admin` + `is_superuser=true`） | 内置系统角色 | 平台所有者、应急恢复 | 全部权限，绕过所有校验 |
| 管理员（授予 `admin` 角色但非超管） | 内置系统角色 | 日常平台管理 | 全部权限码；不能改系统角色、不能授予 admin 角色 |
| 运营人员（`operator`） | 内置系统角色 | 日常业务操作 | Agent/Prompt/知识库/工具/文档/分段全量；模型/供应商只读；无系统管理 |
| 只读访客（`viewer`） | 内置系统角色 | 查看与审核 | 业务模块只读；无写操作；无系统管理 |
| 自定义角色 | 管理员创建 | 按需授权 | 由有权限者按权限码组合 |
| 无角色用户 | 历史/异常数据 | 受限登录 | 仅工作台、个人中心、设置 |

> `admin`、`operator`、`viewer` 为系统内置角色，`is_system=true`；不可删除，`code` 不可修改。

#### 6.3.2 核心用户故事

| 编号 | 角色 | 用户故事 | 关键验收 |
|---|---|---|---|
| US-01 | 任意用户 | 登录后看到自己的姓名、邮箱、角色 | 登录响应含身份；右上角显示真实信息 |
| US-02 | 无角色用户 | 只能看到工作台和个人中心 | 菜单为空；业务 URL 进 403 |
| US-03 | 管理员 | 创建用户必须至少选一个角色 | 前端校验 + 后端 HTTP 200 + code 400 |
| US-04 | 运营人员 | 能用业务功能，但看不到系统管理 | 业务接口 200；用户/角色/权限 403；系统菜单隐藏 |
| US-05 | 只读访客 | 能看业务数据，看不到写按钮 | 写接口 403；写按钮不渲染 |
| US-06 | 超级管理员 | 可访问所有页面接口（自锁保护除外） | 全部接口 200；自锁操作 403 |
| US-07 | 越权用户 | 绕过前端直接调接口也会被拒 | 匿名 401；无权限 403 |
| US-08 | 权限管理员 | 给角色增删权限后，受影响用户下一次请求生效 | 无需重新登录 |
| US-09 | 超级管理员 | 无法删除最后一个超管、自己、系统角色 | 403 / 明确业务错误 |
| US-10 | 权限管理员 | 不能授予自己没有的权限 | 越权授予 403 |
| US-11 | 任意用户 | token 过期跳登录；无权限留在系统内看 403 | 401 清 token；403 不退出 |
| US-12 | 任意用户 | 菜单、路由、按钮三者一致 | 同一权限码驱动三处 |

#### 6.3.3 关键场景走查

**场景 A：管理员新建“运营人员”**

1. 进入「系统管理 → 用户管理」→「新建用户」；
2. 填写用户名、邮箱、密码，勾选「运营人员」；
3. 提交成功，列表展示角色；
4. 该用户登录后：业务菜单可见，系统管理不可见；可创建/编辑/删除 Agent，但 `POST /users` 返回 403。

**场景 B：只读访客尝试删除 Agent**

1. 访客登录，能看到 Agent 列表；
2. 不显示「新建」「编辑」「删除」；
3. 直接请求 `DELETE /api/v1/agents/1` → 403；
4. 前端提示无权限，不退出登录。

**场景 C：超管降级保护**

1. 系统只有一个活跃超管；
2. 尝试删除自己 → 拒绝；
3. 若后续提供取消超管身份能力，取消最后一个超管 → 拒绝；
4. 尝试删除 `admin` 角色 → 拒绝。

**场景 D：权限变更即时生效**

1. 运营人员当前有 `agent:create`；
2. 超管移除该权限；
3. 运营人员下一次新建 Agent → 403；前端刷新身份后按钮消失；
4. 无需重新登录。

### 6.4 权限模型

#### 6.4.1 模型关系

```text
用户 User ──< user_roles >── 角色 Role ──< role_permissions >── 权限 Permission
   │                            │                                │
   │ is_superuser               │ is_system                      │ module
   │ is_active                  │ code（唯一、不可改）            │ code（唯一、不可改）
   └─ 有效权限 = 所有角色权限的并集；is_superuser=true 时视为拥有全部权限
```

#### 6.4.2 权限判定规则

| 编号 | 规则 | 说明 |
|---|---|---|
| R1 | 默认拒绝 | 未明确授予的权限一律没有 |
| R2 | 多角色并集 | 多个角色的有效权限取并集 |
| R3 | 超管绕过 | `is_superuser=true` 且 `is_active=true` 通过所有权限校验 |
| R4 | 无否定权限 | 不支持“拒绝某权限”，只做加法 |
| R5 | 权限码静态绑定 | 权限码与接口一一对应，由系统预置，不允许随意新增 |
| R6 | 后端为准 | 前端隐藏只是体验优化 |
| R7 | 实时判定 | 每次请求从数据库读取角色与权限 |
| R8 | 禁用即失效 | `is_active=false` 时旧 token 不可用，返回 401；本期不提供修改接口，但校验保留 |

#### 6.4.3 权限码规范

- 格式：`资源:动作`，全小写，多词动作用下划线，如 `user:assign_role`；
- 禁止通配符：不再使用 `agent:*`、`model:*`；
- 唯一性：全局唯一；
- 不可变性：创建后不可修改；本期目录固定；后续调整时新增权限码并迁移角色关联；
- 资源命名：单数英文名词，与后端模块一致；
- 动作命名：`read/create/update/delete` + 业务动作 `publish/rollback/start/stop/test/enable/upload/retry/config/assign_role/assign_permission`；
- 前后端共同契约：后端依赖、前端菜单/路由/按钮、数据库记录三处使用同一字符串。

#### 6.4.4 权限目录（52 个生效）

**系统管理（11 个）**

| 权限码 | 名称 | 说明 |
|---|---|---|
| `user:read` | 查看用户 | 用户列表、详情、用户角色列表 |
| `user:create` | 创建用户 | 新建用户 |
| `user:delete` | 删除用户 | 删除用户 |
| `user:assign_role` | 分配用户角色 | 替换用户角色集合 |
| `role:read` | 查看角色 | 角色列表、详情 |
| `role:create` | 创建角色 | 新建自定义角色 |
| `role:update` | 修改角色 | 修改名称、描述 |
| `role:delete` | 删除角色 | 删除自定义角色 |
| `role:assign_permission` | 分配角色权限 | 替换角色权限集合 |
| `permission:read` | 查看权限 | 权限列表、详情 |
| `permission:update` | 修改权限元信息 | 仅名称、描述 |

> 权限目录由系统预置，与接口静态绑定。本方案移除权限新增/删除接口与页面入口；`permission:update` 仅允许修改名称和描述，避免孤儿权限。

**模型与供应商（9 个）**

| 权限码 | 名称 | 说明 |
|---|---|---|
| `provider:read` | 查看供应商 | 列表、详情 |
| `provider:create` | 创建供应商 | 新增 |
| `provider:update` | 修改供应商 | 修改配置 |
| `provider:delete` | 删除供应商 | 删除 |
| `provider:test` | 测试供应商连接 | 连接测试 |
| `model:read` | 查看模型 | 列表、详情 |
| `model:create` | 添加模型 | 新增 |
| `model:update` | 修改模型 | 修改配置 |
| `model:delete` | 删除模型 | 删除 |

**Prompt（6 个）**

| 权限码 | 名称 | 说明 |
|---|---|---|
| `prompt:read` | 查看 Prompt | 列表、详情、版本 |
| `prompt:create` | 创建 Prompt | 新建 |
| `prompt:update` | 修改 Prompt | 内容、变量 |
| `prompt:delete` | 删除 Prompt | 删除 |
| `prompt:publish` | 发布 Prompt | 发布新版本 |
| `prompt:rollback` | 回滚 Prompt | 回滚历史版本 |

**知识库（12 个）**

| 权限码 | 名称 | 说明 |
|---|---|---|
| `knowledge:read` | 查看知识库 | 列表、详情、文档列表 |
| `knowledge:create` | 创建知识库 | 新建 |
| `knowledge:update` | 修改知识库 | 基本信息 |
| `knowledge:delete` | 删除知识库 | 删除 |
| `knowledge:config` | 修改知识库配置 | 分段/检索策略 |
| `knowledge:test` | 知识库检索测试 | 检索命中测试 |
| `document:upload` | 上传文档 | 上传到知识库 |
| `document:delete` | 删除文档 | 删除文档 |
| `document:retry` | 重试文档处理 | 重试失败文档 |
| `segment:read` | 查看分段 | 分段列表 |
| `segment:update` | 编辑分段 | 修改内容 |
| `segment:delete` | 删除分段 | 删除 |

**工具（6 个）**

| 权限码 | 名称 | 说明 |
|---|---|---|
| `tool:read` | 查看工具 | 列表、详情 |
| `tool:create` | 注册工具 | 新建 |
| `tool:update` | 修改工具 | 修改配置 |
| `tool:delete` | 删除工具 | 删除 |
| `tool:test` | 测试工具 | 调用测试 |
| `tool:enable` | 启用/禁用工具 | 启用或禁用 |

**Agent（8 个）**

| 权限码 | 名称 | 说明 |
|---|---|---|
| `agent:read` | 查看 Agent | 列表、详情、版本 |
| `agent:create` | 创建 Agent | 新建 |
| `agent:update` | 修改 Agent | 修改配置 |
| `agent:delete` | 删除 Agent | 删除 |
| `agent:start` | 启动 Agent | 启动运行 |
| `agent:stop` | 停止 Agent | 停止运行 |
| `agent:publish` | 发布 Agent | 发布版本 |
| `agent:rollback` | 回滚 Agent | 回滚版本 |

#### 6.4.5 预留权限（8 个，不参与后端鉴权）

| 权限码 | 名称 | 状态 |
|---|---|---|
| `model:test` | 测试模型 | 预留；前端暂按 `model:read` 放行 |
| `agent:test` | 测试 Agent | 预留；前端暂按 `agent:read` 放行 |
| `conversation:read` | 查看对话日志 | 预留，后端接口未实现 |
| `analytics:read` | 查看数据统计 | 预留，后端接口未实现 |
| `apikey:read` | 查看 API 密钥 | 预留，后端接口未实现 |
| `audit:read` | 查看审计日志 | 预留，后端接口未实现 |
| `alert:read` | 查看告警规则 | 预留，后端接口未实现 |
| `settings:read` | 查看系统配置 | 预留，后端接口未实现 |

> 预留权限只控制前端可见性，**不构成安全边界**；后端接口落地时必须补校验。

#### 6.4.6 内置角色权限矩阵

图例：`全部` = 该资源所有权限；`只读` = 所有 `:read`；`—` = 无。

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

补充：

- `admin` 角色权限由系统维护，始终为全部 60 个目录权限，不可裁剪；
- `operator`/`viewer` 默认矩阵如上；超管可调整其权限，但不可删角色、不可改 code；
- `model:test`/`agent:test` 本期不授予 operator/viewer，对应页面按 read 放行；
- 自定义角色可组合 52+8 权限，但须满足 6.4.9 读依赖与 6.5.8 防越权规则。

#### 6.4.7 数据模型增量

| 表 | 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|---|
| `roles` | `is_system` | Boolean | `false` | 系统角色标识 |
| `permissions` | `module` | String(50) | 由 code 前缀派生 | 权限模块 |
| `permissions` | `is_system` | Boolean | `true` | 本期全部为 true |

不新增表；`users.is_superuser`、`users.is_active`、两张关联表不变。

#### 6.4.8 治理规则

| 场景 | 规则 | 违反时行为 |
|---|---|---|
| 删除系统角色 | 禁止 | HTTP 403 + code 403 |
| 修改 admin 角色权限 | 禁止 | HTTP 403 + code 403 |
| 非超管修改 operator/viewer | 禁止 | HTTP 403 + code 403 |
| 删除被用户引用的自定义角色 | 禁止 | HTTP 200 + code 409 |
| 修改角色 code | 禁止 | HTTP 200 + code 400 |
| 修改权限 code | 禁止 | HTTP 200 + code 400 |
| 创建用户未选角色 | 禁止 | HTTP 200 + code 400 |
| 分配空角色列表 | 禁止 | HTTP 200 + code 400 |
| 删除自己 | 禁止 | HTTP 403 + code 403 |
| 删除最后一个活跃超管 | 禁止 | HTTP 403 + code 403 |
| 移除自己的最后一个角色 | 禁止 | HTTP 403 + code 403 |
| 非超管授予 admin 角色 | 禁止 | HTTP 403 + code 403 |
| 非超管授予自己没有的权限 | 禁止 | HTTP 403 + code 403 |
| 非超管管理系统角色 | 禁止 | HTTP 403 + code 403 |
| 自定义角色写权限缺少 read 依赖 | 禁止 | HTTP 200 + code 400 |

> 活跃超管：`is_superuser=true` 且 `is_active=true`。  
> 401/403 用 HTTP 状态 + code；400/409 用 HTTP 200 + code；同时命中多条规则时 403 优先。  
> `RoleUpdate`/`PermissionUpdate` 必须显式拒绝 `code` 字段（不能静默忽略），否则“修改 code 返回 400”无法实现。

#### 6.4.9 自定义角色权限依赖

授予写权限时必须同时授予对应读取权限；后端保存角色权限时校验，缺失返回 HTTP 200 + code 400。

| 写权限 | 必须同时授予 |
|---|---|
| `user:create`、`user:delete`、`user:assign_role` | `user:read`；`user:create`、`user:assign_role` 还需 `role:read` |
| `role:create`、`role:update`、`role:delete` | `role:read` |
| `role:assign_permission` | `role:read` + `permission:read` |
| `permission:update` | `permission:read` |
| Agent 写权限 | `agent:read` |
| Prompt 写权限 | `prompt:read` |
| Knowledge 写权限 | `knowledge:read` |
| Document 写权限 | `knowledge:read` |
| Segment 写权限 | `segment:read` |
| Tool 写权限 | `tool:read` |
| Provider 写权限 | `provider:read` |
| Model 写权限 | `model:read` |

> 内置角色已满足依赖。自定义角色缺少依赖时，前端选择器无法加载，必须在授权时拦截。

### 6.5 后端鉴权需求

#### 6.5.1 公开接口白名单

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 健康检查 |
| GET | `/api/v1/captcha` | 获取验证码 |
| POST | `/api/v1/captcha` | 校验验证码 |
| POST | `/api/v1/auth/login` | 登录 |

- CORS 预检 `OPTIONS` 不计入业务接口；
- Swagger `/docs`、`/openapi.json` 生产环境应关闭或保护；
- 白名单外所有接口必须登录；其中 70 个业务接口必须做权限校验。

#### 6.5.2 双层校验要求

1. **登录校验**：Bearer token → 用户；无效/过期/不存在/禁用 → 401；
2. **权限校验**：有效权限包含接口权限码，或 `is_superuser=true` → 通过；否则 403。

实现约束：

- 统一权限依赖/装饰器，禁止每个接口各写一套；
- 70 个接口必须显式声明权限码；
- 仅登录接口只有 `/users/me`、`/auth/me`；
- 权限码必须来自 6.4.4/6.4.5；
- 前端隐藏不能替代后端校验。

#### 6.5.3 接口与权限映射总表

路径省略 `/api/v1`。

**用户（7 个）**

| 权限码 | 接口 |
|---|---|
| `user:read` | `GET /users`、`GET /users/search`、`GET /users/{user_id}`、`GET /users/{user_id}/roles` |
| `user:create` | `POST /users` |
| `user:delete` | `DELETE /users/{user_id}` |
| `user:assign_role` | `PUT /users/{user_id}/roles` |

**角色（7 个）**

| 权限码 | 接口 |
|---|---|
| `role:read` | `GET /roles/`、`GET /roles/search`、`GET /roles/{role_id}` |
| `role:create` | `POST /roles` |
| `role:update` | `PUT /roles/{role_id}` |
| `role:delete` | `DELETE /roles/{role_id}` |
| `role:assign_permission` | `PUT /roles/{role_id}/permissions` |

**权限（4 个）**

| 权限码 | 接口 |
|---|---|
| `permission:read` | `GET /permissions/`、`GET /permissions/search`、`GET /permissions/{permission_id}` |
| `permission:update` | `PUT /permissions/{permission_id}` |

> `POST /permissions`、`DELETE /permissions/{permission_id}` 本方案移除。

**供应商（6 个）**

| 权限码 | 接口 |
|---|---|
| `provider:read` | `GET /providers`、`GET /providers/{provider_id}` |
| `provider:create` | `POST /providers` |
| `provider:update` | `PUT /providers/{provider_id}` |
| `provider:delete` | `DELETE /providers/{provider_id}` |
| `provider:test` | `POST /providers/{provider_id}/test` |

**模型（5 个）**

| 权限码 | 接口 |
|---|---|
| `model:read` | `GET /models`、`GET /models/{model_id}` |
| `model:create` | `POST /models` |
| `model:update` | `PUT /models/{model_id}` |
| `model:delete` | `DELETE /models/{model_id}` |

**Prompt（8 个）**

| 权限码 | 接口 |
|---|---|
| `prompt:read` | `GET /prompts`、`GET /prompts/{prompt_id}`、`GET /prompts/{prompt_id}/versions` |
| `prompt:create` | `POST /prompts` |
| `prompt:update` | `PUT /prompts/{prompt_id}` |
| `prompt:delete` | `DELETE /prompts/{prompt_id}` |
| `prompt:publish` | `POST /prompts/{prompt_id}/publish` |
| `prompt:rollback` | `POST /prompts/{prompt_id}/rollback` |

**知识库（15 个）**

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

**工具（8 个）**

| 权限码 | 接口 |
|---|---|
| `tool:read` | `GET /tools`、`GET /tools/{tool_id}` |
| `tool:create` | `POST /tools` |
| `tool:update` | `PUT /tools/{tool_id}` |
| `tool:delete` | `DELETE /tools/{tool_id}` |
| `tool:test` | `POST /tools/{tool_id}/test` |
| `tool:enable` | `POST /tools/{tool_id}/enable`、`POST /tools/{tool_id}/disable` |

**Agent（10 个）**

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

**仅登录（2 个）**

| 接口 | 说明 |
|---|---|
| `GET /users/me` | 当前用户基本信息；保留兼容 |
| `GET /auth/me` | 当前用户 + 角色 + 权限集合；新增 |

> 计数口径：V1 现有 76 个路由接口，移除权限新增/删除 2 个后 74 个；公开 3 个、仅登录 1 个、需权限 70 个。新增 `/auth/me` 后共 75 个（不含 `/health`）：公开 3、仅登录 2、需权限 70。

#### 6.5.4 登录与当前身份

**登录响应扩展**（`POST /api/v1/auth/login`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `access_token` | string | JWT |
| `token_type` | string | `bearer` |
| `user` | object | id、username、email、is_superuser、is_active |
| `roles` | array | id、code、name |
| `permissions` | string[] | 去重、字典序 |

规则：

- `permissions` 为所有角色权限并集；
- 超管返回全部 60 个目录权限，但后端仍以绕过为准；
- token 不写权限码/角色；
- 登录失败仍按现有业务码返回。

**`GET /api/v1/auth/me`**：要求登录，不要求业务权限；返回 `user`、`roles`、`permissions`。用于刷新恢复、403 后刷新身份。

**`GET /users/me`**：保留基础用户信息，避免破坏现有调用；前端新代码统一用 `/auth/me`。

#### 6.5.5 请求/响应 Schema 增量

| Schema | 增量 | 说明 |
|---|---|---|
| `UserCreate` | `role_ids: list[int]` 必填，至少 1 个 | 创建与角色绑定同一事务；空列表 400 |
| `UserRead` | `roles: list[RoleBrief]`（或列表专用 Schema） | 列表/搜索返回角色；登录/me 的 user 不重复携带 |
| `RoleRead` | `is_system: bool` | 前端识别系统角色 |
| `PermissionRead` | `module: str`、`is_system: bool` | 前端分组；本期 is_system=true |
| `RoleUpdate` / `PermissionUpdate` | 显式拒绝 `code` | 不能静默忽略；修改 code 返回 400 |
| `LoginResponse` | `user`、`roles`、`permissions` | 见 6.5.4 |
| `MeResponse` | `user`、`roles`、`permissions` | 见 6.5.4 |

补充：

- `POST /users` 仅要求 `user:create`；`role_ids` 受 6.5.8 防越权约束；
- 用户列表角色必须预加载，禁止 N+1；
- 前端 `BackendUser`、`createUser` 同步增加 `roles` / `role_ids`。

#### 6.5.6 错误码与 HTTP 状态

| 场景 | HTTP | code | 前端行为 |
|---|---|---|---|
| 未带/无效/过期 token | 401 | 401 | 清 token 与身份，跳登录，记录回跳 |
| 用户不存在 | 401 | 401 | 同上 |
| 用户被禁用 | 401 | 401 | 同上 |
| 已登录但缺权限 | 403 | 403 | 不退出；显示 403/提示；刷新身份 |
| 登录表单校验失败 | 200 | 10001-10004 | 登录页展示错误 |
| 业务规则不满足 | 200 | 400/409 | 展示业务错误 |
| 未捕获异常 | 500 | 500 | 通用错误 |

关键要求：

- 401/403 必须同时体现在 HTTP 状态和响应体 code；
- `BizException` 需为认证/权限异常单独处理；
- 不得把无权限返回 401；
- 不得把 403 返回 200 + 普通业务码。

#### 6.5.7 权限实时性与性能

| 要求 | 说明 |
|---|---|
| 实时读取 | 每次请求查库，变更下一次请求生效 |
| 不写 token | token 只存用户标识 |
| 预加载 | `selectin`/`selectinload` 加载 roles/permissions，避免 N+1 |
| 本期无缓存 | 不引入 Redis 权限缓存 |
| 后续优化 | Redis 缓存按用户维度，变更失效 |
| 失效场景 | 角色删除、角色权限变更、用户角色变更、用户禁用 |

#### 6.5.8 防越权规则

| 规则 | 说明 |
|---|---|
| 系统角色只能超管管理 | 非超管不能改 admin/operator/viewer |
| 只有超管能授予 admin 角色 | 非超管 `PUT /users/{id}/roles` 传 admin → 403 |
| 授予权限必须是自身子集 | 非超管分配权限不能超出自身有效权限 |
| 授予角色必须是自身子集 | 非超管分配角色不能超出自身权限 |
| 创建用户时的角色授予 | `role_ids` 受同样规则；`user:create` 即可创建，不额外要求 `user:assign_role` |
| 不能提权自己 | 不能给自己分配超出当前权限的角色/权限 |
| 不能删除自己 | 删除自己 403；本期无禁用接口，后续禁用同样 403 |
| 不能移除最后一个超管 | 删除/取消超管身份时，无其他活跃超管 → 403 |

> 超管不受子集限制，但系统角色保护、最后超管保护对超管同样生效。

#### 6.5.9 审计日志

本期不新增审计表，以下操作写结构化日志（loguru）：

| 事件 | 必填字段 |
|---|---|
| 登录成功/失败 | 用户名、用户 id（成功）、IP、UA、结果、原因 |
| 创建/删除用户 | 操作人、目标用户、用户名、角色 |
| 分配用户角色 | 操作人、目标用户、变更前后角色 |
| 创建/修改/删除角色 | 操作人、角色、变更前后字段 |
| 分配角色权限 | 操作人、角色、变更前后权限码 |
| 修改权限元信息 | 操作人、权限、变更前后名称/描述 |
| 越权尝试 | 操作人、路径、所需权限、实际权限、IP |

约束：

- 不记录密码、token、验证码明文；
- **必须移除**现有 `deps.py` 的 token `print` 与 `auth/service.py` 的 token `logger.info`；
- 完整审计页面/审计表后续实现；本期 `audit:read` 仅控制菜单可见性。

### 6.6 前端权限需求

#### 6.6.1 身份状态管理

| 要求 | 说明 |
|---|---|
| 登录即存身份 | 保存 user、roles、permissions |
| 刷新恢复 | 调用 `/auth/me`；加载态不渲染业务菜单 |
| 权限判断 | `hasPermission`、`hasAnyPermission`、`hasAllPermissions` |
| 状态方案 | React Context 或轻量方案 |
| 禁止角色名判断 | 不写 `role === 'admin'` |
| 退出清理 | 清 token、身份、权限 |
| Mock | Mock 身份默认 admin 全部权限；验收用真实后端 |

#### 6.6.2 路由守卫与 403

| 场景 | 行为 |
|---|---|
| 未登录 | 跳 `/login`，记录回跳 |
| 无路由权限 | 渲染 `/403`，不退出 |
| 身份加载中 | 全屏加载 |
| 401 | 清 token，跳登录 |
| 403 | 不退出；提示；刷新身份 |
| 403 页面 | 页面名、缺失权限、返回工作台 |

新增 `/403`，位于主布局内，仅登录可访问。

#### 6.6.3 菜单过滤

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
| 系统管理（分组） | 任一子项权限 |
| └ 用户管理 | `user:read` |
| └ 角色管理 | `role:read` |
| └ 权限管理 | `permission:read` |
| └ API 密钥 | `apikey:read`（预留） |
| └ 审计日志 | `audit:read`（预留） |
| └ 告警规则 | `alert:read`（预留） |
| └ 系统配置 | `settings:read`（预留） |

规则：

- 子项全无权限时分组隐藏；
- 菜单过滤不替代路由守卫/后端校验；
- 自定义角色访问子资源时需同时授予父级 read（如 `segment:read` + `knowledge:read`、`provider:read` + `model:read`）；
- 工作台对所有登录用户可见；其数据接口（如 `/dashboard/*`）不在本期范围，接口缺失时显示空态/占位。

#### 6.6.4 按钮级控制

无权限按钮**不渲染**。关键映射：

| 页面 | 操作 | 权限 |
|---|---|---|
| Agent | 新建/编辑/删除/启动/停止/发布 | `agent:create/update/delete/start/stop/publish` |
| Agent 版本 | 回滚 | `agent:rollback` |
| 模型 | 新增/编辑/删除 | `model:create/update/delete` |
| 供应商 | 新增/编辑/删除/测试 | `provider:create/update/delete/test` |
| Prompt | 新建/编辑/删除/发布/回滚 | `prompt:create/update/delete/publish/rollback` |
| 知识库 | 新建/编辑/删除/配置/测试 | `knowledge:create/update/delete/config/test` |
| 知识库文档 | 上传/删除/重试 | `document:upload/delete/retry` |
| 知识库分段 | 查看/编辑/删除 | `segment:read/update/delete` |
| 工具 | 注册/编辑/删除/测试/启停 | `tool:create/update/delete/test/enable` |
| 用户管理 | 新建/删除/分配角色 | `user:create/delete/assign_role` |
| 角色管理 | 新建/编辑/删除/分配权限 | `role:create/update/delete/assign_permission` |
| 权限管理 | 编辑名称/描述 | `permission:update` |

#### 6.6.5 页面改造清单

见 4.11，V3 将两处合并为同一清单；实现时以 4.11 为准。

#### 6.6.6 路由与权限映射

| 路由 | 页面 | 权限 |
|---|---|---|
| `/` | 工作台 | 仅登录 |
| `/profile` | 个人资料 | 仅登录 |
| `/settings` | 账户设置 | 仅登录 |
| `/403` | 无权限 | 仅登录 |
| `/agents`、`/agents/:id`、`/agents/:id/test`、`/agents/:id/versions`、`/agents/:id/monitor` | Agent 列表/详情/测试/版本/监控 | `agent:read` |
| `/agents/create` | 新建 Agent | `agent:create` |
| `/agents/:id/edit` | 编辑 Agent | `agent:update` |
| `/models` | 模型列表 | `model:read` |
| `/models/create` | 新增模型 | `model:create` |
| `/models/:id/edit` | 编辑模型 | `model:update` |
| `/models/:id/test` | 模型测试 | `model:read`（预留 `model:test`） |
| `/models/providers` | 供应商管理 | `provider:read` |
| `/prompts`、`/prompts/:id/versions` | Prompt 列表/版本 | `prompt:read` |
| `/prompts/create` | 新建 Prompt | `prompt:create` |
| `/prompts/:id/edit` | 编辑 Prompt | `prompt:update` |
| `/knowledge`、`/knowledge/:id`、`/knowledge/:id/documents` | 知识库列表/详情/文档 | `knowledge:read` |
| `/knowledge/create` | 新建知识库 | `knowledge:create` |
| `/knowledge/:id/segments` | 分段管理 | `segment:read` |
| `/knowledge/:id/test` | 检索测试 | `knowledge:test` |
| `/tools`、`/tools/:id` | 工具列表/详情 | `tool:read` |
| `/tools/create` | 注册工具 | `tool:create` |
| `/conversations`、`/conversations/:id` | 对话日志 | `conversation:read`（预留） |
| `/analytics`、`/analytics/costs`、`/analytics/evaluation` | 数据统计 | `analytics:read`（预留） |
| `/system/users` | 用户管理 | `user:read` |
| `/system/roles` | 角色管理 | `role:read` |
| `/system/permissions` | 权限管理 | `permission:read` |
| `/system/api-keys` | API 密钥 | `apikey:read`（预留） |
| `/system/audit` | 审计日志 | `audit:read`（预留） |
| `/system/alerts` | 告警规则 | `alert:read`（预留） |
| `/system/settings` | 系统配置 | `settings:read`（预留） |

#### 6.6.7 Mock 模式要求

- `VITE_USE_MOCK=true` 可用于纯前端开发；
- Mock 登录默认 admin 全部权限；
- Mock 权限判断走同一套 `hasPermission`；
- Mock 角色/权限数据必须使用 52+8 的 60 个目录码，禁止 `*`、`agent:write` 等；
- Mock 不得用于安全验收；验收用 `VITE_USE_MOCK=false`。

### 6.7 数据迁移与初始化

#### 6.7.1 数据库变更

| 变更 | 说明 |
|---|---|
| `roles.is_system` | Boolean 非空，默认 false；系统角色 true |
| `permissions.module` | String(50) 非空；按 code 前缀回填 |
| `permissions.is_system` | Boolean 非空，默认 true |
| 索引 | 建议 `permissions.module` 普通索引 |

#### 6.7.2 预置数据同步

1. 按 code 幂等 upsert 系统权限；运行时目录以代码常量（52+8）为唯一事实来源；
2. 按 code 幂等 upsert 系统角色，`is_system=true`；
3. `admin` 角色每次同步拥有全部 60 个目录权限，并移除目录外关联；
4. `operator`/`viewer` 首次创建写入默认矩阵；已存在时，若权限集合等于 V1 默认值或为空，一次性升级为 V3 矩阵，否则保留手工调整；
5. 新增权限只自动授予 admin；operator/viewer 由超管确认；
6. 同步事务化、可重复、失败回滚。

#### 6.7.3 历史数据迁移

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
| `user:update` | 删除（无绑定接口；删除角色关联） |

迁移规则：

1. 创建/同步 52+8 目录；删除所有目录外权限（含 `user:update`）及关联；
2. 按上表迁移旧码，保留原访问范围；
3. 一次性升级 operator（若等于 V1 默认 `user:list`、`role:list`、`permission:list`）；
4. 创建 viewer 并写入默认矩阵；
5. admin 角色拥有全部 60 个权限；admin 用户拥有 admin 角色且 `is_superuser=true`；
6. 自定义角色只做权限码映射；缺少 6.4.9 读依赖时记录告警；
7. 无角色用户保持无角色，仅工作台/个人中心；
8. 迁移前备份；事务执行；迁移后执行 6.8 验收。

#### 6.7.4 回滚方案

| 层级 | 回滚 |
|---|---|
| 数据库结构 | Alembic downgrade 删除新增字段 |
| 权限数据 | 从备份恢复；通配权限无法自动还原 |
| 后端代码 | 回滚上一版本；旧代码不读新字段 |
| 前端代码 | 回滚上一版本；旧前端不调用 `/auth/me` |
| 发布顺序 | 后端先发布、前端随后；同版本窗口完成 |

> 401/403 的 HTTP 状态变化影响前端行为，前后端必须同版本发布。

### 6.8 验收标准

#### 6.8.1 后端验收

| 编号 | 验收项 | 预期 |
|---|---|---|
| BE-01 | 匿名访问 70 个需权限接口 | 全部 401 |
| BE-02 | 匿名访问 `/users/me`、`/auth/me` | 全部 401 |
| BE-03 | 匿名访问白名单 | 正常返回 |
| BE-04 | 无角色用户访问业务接口 | 全部 403；两个 me 接口 200 |
| BE-05 | viewer 访问业务 `:read` | 200；系统管理 `:read` 403 |
| BE-06 | viewer 访问写接口 | 403 |
| BE-07 | operator 访问 Agent/Prompt/KB/Tool/文档/分段读写 | 200；模型/供应商写 403 |
| BE-08 | operator 访问用户/角色/权限管理 | 403 |
| BE-09 | admin 角色非超管访问业务与权限查看/修改 | 200；改系统角色 403；授予 admin 403 |
| BE-10 | 超管无角色访问全部接口 | 200（自锁保护除外） |
| BE-11 | 登录响应字段 | user/roles/permissions；并集去重 |
| BE-12 | `/auth/me` | 与登录身份一致 |
| BE-13 | 权限变更后下一次请求 | 立即生效 |
| BE-14 | `is_active=false` 后旧 token | 401（数据库置位验证） |
| BE-15 | 403 后前端刷新身份 | 菜单/按钮修正 |
| BE-16 | 创建用户未选角色 | HTTP 200 + code 400 |
| BE-17 | 分配空角色列表 | HTTP 200 + code 400 |
| BE-18 | 删除系统角色 | HTTP 403 + code 403 |
| BE-19 | 删除被用户引用的自定义角色 | HTTP 200 + code 409 |
| BE-20 | 迁移后孤儿权限清理 | 仅 52+8；`user:update` 等被删除 |
| BE-21 | 删除自己/最后一个超管 | HTTP 403 + code 403 |
| BE-22 | 非超管授予 admin 角色 | HTTP 403 + code 403 |
| BE-23 | 非超管授予自己没有的权限 | HTTP 403 + code 403 |
| BE-24 | 权限码与接口映射覆盖率 | 70/70 |
| BE-25 | RBAC 变更日志 | 关键操作有结构化日志 |
| BE-26 | admin 业务演示流程 | CRUD 0 回归；有意变更除外 |
| BE-27 | `POST /users` 原子创建 | `role_ids` 必填；同一事务；空列表 400 |
| BE-28 | 列表/详情契约 | 用户列表返回 roles；RoleRead 含 is_system；PermissionRead 含 module/is_system |
| BE-29 | 自定义角色写权限依赖 | 缺少 read 依赖返回 400 |
| BE-30 | 权限新增/删除接口 | 已移除（404/405）；页面无入口 |

#### 6.8.2 前端验收

| 编号 | 验收项 | 预期 |
|---|---|---|
| FE-01 | admin 登录 | 菜单全量、按钮全量、页面可进 |
| FE-02 | operator 登录 | 业务菜单可见；系统管理不可见；业务写按钮可见；模型/供应商只读；系统 URL 进 403 |
| FE-03 | viewer 登录 | 业务菜单可见；写按钮不渲染；写接口 403 |
| FE-04 | 无角色登录 | 仅工作台/个人中心/设置；业务菜单隐藏；业务 URL 进 403 |
| FE-05 | 右上角身份 | 真实用户名/邮箱 |
| FE-06 | token 过期 | 清 token，跳登录，回跳 |
| FE-07 | 接口 403 | 不退出；提示；刷新身份 |
| FE-08 | 直接访问无权限路由 | 403 页面 |
| FE-09 | 新建用户 | 角色必选；列表展示角色 |
| FE-10 | 角色管理 | 系统角色标识；删除禁用；admin 权限只读 |
| FE-11 | 权限管理 | 只读目录；可编辑名称/描述；无新增/删除 |
| FE-12 | 菜单/路由/按钮一致性 | 同一权限码驱动 |
| FE-13 | 刷新页面 | 身份恢复，菜单不闪烁 |
| FE-14 | 退出登录 | 清身份；后退不能回业务页 |
| FE-15 | Mock 模式 | 可开发；真实模式验收通过 |

#### 6.8.3 验收账号建议

| 账号 | 角色 | 用途 |
|---|---|---|
| `admin / 123456` | admin + 超管 | 全功能回归 |
| `operator / 123456` | operator | 业务全功能；系统管理拒绝 |
| `viewer / 123456` | viewer | 只读；写拒绝 |
| 测试无角色用户 | 无角色 | 仅工作台/个人中心 |

> 除 admin 外的演示账号由初始化脚本或测试夹具创建，生产可删除。

### 6.9 风险、依赖与约束

#### 6.9.1 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 超管自锁 | 无法管理 | 最后超管/删除自己/系统角色保护；运维恢复手册 |
| 401/403 契约变更 | 旧前端异常 | 前后端同版本；前端兼容 HTTP 状态与业务码 |
| 权限目录与接口漂移 | 漏校验/校验不存在的码 | 权限目录单一事实来源；70 接口映射测试 |
| 迁移覆盖自定义调整 | 手工配置丢失 | 只迁移旧码；operator 仅默认值时升级；备份 |
| 性能下降 | 每次多查角色权限 | 预加载避免 N+1；后续按需 Redis |
| 前端权限过期 | 菜单与后端不一致 | 403 刷新；页面刷新拉 `/auth/me` |
| 工作台/预留模块接口不可用 | 落地页报错 | 不在本期范围；显示空态/占位 |
| 预留模块被误认为已受保护 | 安全误判 | 标注仅前端可见性；后端落地补校验 |
| 权限管理页误建无效权限 | 管理员困惑 | 移除新增/删除接口，目录只读 |

#### 6.9.2 依赖

| 依赖 | 说明 |
|---|---|
| Alembic | 新增字段迁移 |
| 现有 JWT/验证码 | 登录链路不变 |
| 现有 `lazy="selectin"` | 角色/权限预加载基础 |
| 前端 `AuthGuard`/`apiClient` | 在现有基础上扩展 |
| 初始化脚本 | 目录同步、角色矩阵、旧码迁移 |

#### 6.9.3 约束

1. 不改变统一响应结构；仅认证/权限异常增加 HTTP 状态语义。
2. 除移除权限新增/删除接口外，不改变现有业务接口路径与方法。
3. 不引入新的 RBAC 框架，沿用 FastAPI 依赖注入。
4. 权限码前后端与数据库三处一致。
5. 所有权限判断必须在后端执行。
6. 生产环境关闭或保护 Swagger。

### 6.10 范围边界与后续演进

#### 6.10.1 本期范围

- 52 个生效权限 + 8 个预留权限；
- 70 个接口后端权限校验；
- 移除权限新增/删除接口与页面入口；
- 登录/`auth/me` 身份下发；
- 前端菜单/路由/按钮/403；
- 新建用户强制角色，列表返回角色；
- 系统角色/超管/自锁/越权保护；
- 旧权限码迁移、孤儿权限清理、预置数据同步；
- RBAC 结构化日志。

#### 6.10.2 后续版本

| 方向 | 说明 |
|---|---|
| 数据范围权限 | `data_scope`，按 `created_by` 过滤 |
| 组织与多租户 | 部门树、租户隔离 |
| 审计中心 | 审计表、查询、导出、告警 |
| API Key 权限 | 权限范围、速率限制、调用审计 |
| 权限缓存 | Redis 缓存有效权限 |
| 权限申请审批 | 申请 → 审批 → 自动授权 |
| 临时权限 | 有效期、到期回收 |
| SSO / LDAP | 企业统一登录 |
| 前端实时推送 | WebSocket/SSE 通知权限变更 |

#### 6.10.3 明确不做

- 数据行级隔离、组织/多租户、SSO/LDAP/OAuth；
- API Key 权限范围；
- 审计数据表/页面；
- 权限审批流/临时权限/有效期；
- 用户禁用/编辑接口（现有 `is_active` 校验保留，禁用保护规则后续接口落地时生效）；
- 工作台/对话/统计等预留模块后端接口；
- 前端实时推送；
- 除明确要求外，不重构现有业务接口路径与返回结构。

### 6.11 决策记录

#### 6.11.1 用户已确认

| 编号 | 决策 | 结论 | 影响 |
|---|---|---|---|
| D-01 | 权限模型 | 功能权限细粒度（标准 RBAC），不做数据范围 | 权限码到资源+动作；列表不做 created_by 过滤 |
| D-02 | 新建用户角色 | 创建时必须至少一个角色；无角色用户仅工作台/个人中心 | 接口与页面必选校验；受限登录 |

#### 6.11.2 分析师建议决策

| 编号 | 决策 | 建议 | 理由 |
|---|---|---|---|
| D-03 | 超管绕过 | `is_superuser=true` 绕过所有校验 | 避免权限配置错误导致不可管理 |
| D-04 | 系统角色保护 | admin/operator/viewer 不可删、code 不可改；admin 权限不可裁剪 | 防止自锁与演示数据破坏 |
| D-05 | 权限目录只读 | 页面只编辑名称/描述；新增/删除接口与入口移除 | 权限码静态绑定，避免孤儿权限 |
| D-06 | 401/403 | HTTP 401/403 + 响应体 code | 前端准确区分 |
| D-07 | 权限实时性 | 每次查库，不写 token，不做 Redis 缓存 | 正确性优先 |
| D-08 | 权限变更即时生效 | 无需重新登录 | 企业权限预期 |
| D-09 | 越权授予限制 | 非超管只能授予自身子集；只有超管授予 admin | 防自我提权 |
| D-10 | 审计范围 | 本期只写结构化日志 | 控制范围 |
| D-11 | 预留权限 | 对话/统计/API Key/审计/告警/配置仅控制前端可见性 | 后续迁移成本低；非安全边界 |
| D-12 | operator 矩阵 | 业务全量 + 模型/供应商只读；无系统管理 | 运营不管理权限 |
| D-13 | viewer 角色 | 新增内置只读角色 | 最小权限模板 |
| D-14 | 权限管理接口 | 移除新增/删除；仅保留查看与名称/描述修改 | 孤儿权限无法执行 |
| D-15 | 用户禁用接口 | 本期不新增；现有 is_active 校验保留 | 控制范围 |

#### 6.11.3 待技术评审

| 编号 | 事项 | 建议 |
|---|---|---|
| T-01 | 权限校验实现形式 | 统一依赖，具体形式后端评审 |
| T-02 | 401/403 异常类划分 | 新增异常或异常处理器按 code 映射 |
| T-03 | 是否引入 Redis 权限缓存 | 本期不引入 |
| T-04 | agent:start/stop 是否合并 | 保留拆分 |
| T-05 | model:test/agent:test 启用时机 | 后端接口落地时 |
| T-06 | 审计日志是否落库 | 本期只落文件 |
| T-07 | 权限同步触发方式 | 手动命令 + 启动时缺失检查 |
| T-08 | 前端权限刷新频率 | 登录/刷新/403 时刷新 |

### 6.12 自动审核记录（来自 V2）

#### 6.12.1 审核结论

- 已执行两轮独立自动审核：可实施性审核 + 对抗性一致性审核。
- 覆盖 76 个路由、52+8 权限码、70 个映射接口、角色矩阵、迁移、前端映射。
- 共 19 项发现：1 阻断、9 重要、9 一般；全部修正。
- 结论：通过自动审核，V2 已用户终审通过；V3 合并时保留记录。

#### 6.12.2 审核发现与处理

| 编号 | 级别 | 发现 | 处理 |
|---|---|---|---|
| A-01 | 阻断 | operator 迁移后既不匹配 V1 默认，也不匹配 V2 矩阵 | 增加“等于 V1 默认则一次性升级”规则 |
| A-02 | 重要 | `user:update` 无绑定接口，迁移遗漏 | 迁移删除孤儿权限及关联 |
| A-03 | 重要 | 保留权限 POST/DELETE 会产生孤儿权限 | 移除接口与页面入口，目录固定 52+8 |
| A-04 | 重要 | RoleRead/PermissionRead 缺字段 | 增加 Schema 增量 |
| A-05 | 重要 | POST /users 无 role_ids | UserCreate 增加 role_ids，原子创建 |
| A-06 | 重要 | 用户列表无 roles | 列表/搜索返回角色，预加载 |
| A-07 | 重要 | 禁用规则无接口 | 明确本期不新增禁用接口 |
| A-08 | 重要 | 现有代码明文打印 token | 明确移除 token 日志 |
| A-09 | 重要 | 0 回归与有意变更冲突 | 明确有意变更清单 |
| A-10 | 重要 | 400/409 是 HTTP 还是业务码不清 | 明确 400/409 用 HTTP 200 + 业务码 |
| A-11 | 一般 | operator 模型/供应商只读与 FE-02 冲突 | 明确写按钮范围 |
| A-12 | 一般 | BE-09 权限接口口径 | 限定权限查看/修改 |
| A-13 | 一般 | 计数未说明 /health | 明确计数不含 /health |
| A-14 | 一般 | provider:read 自定义角色无菜单落点 | 增加父级 read 依赖 |
| A-15 | 一般 | 预留模块并非都走 Mock | 改为“后端未实现，Mock 取决于配置” |
| A-16 | 一般 | Mock 数据使用目录外码 | 必须使用 60 个目录码 |
| A-17 | 一般 | Update Schema 静默忽略 code | 显式拒绝 code |
| A-18 | 一般 | 自定义角色缺读依赖 | 增加 6.4.9 依赖规则 |
| A-19 | 一般 | 工作台接口不在本期 | 明确只保证可进入，空态 |

#### 6.12.3 用户审核意见

- **2026-12-02：用户终审通过 V2。** 批准提交 `docs/prd/PROJECT_PRD_V2.md` 并推送 GitHub。
- V3 是 V2 与 V1 的合并稿，合并后需用户重新评审。

---

# 第三部分　开发与运维

## 7. 开发约定与规范

### 7.1 后端开发规范

**新增业务模块的标准步骤**：

1. 在 `src/modules/` 下创建模块目录；
2. `model.py`（继承 `BaseModel`）；
3. `schema.py`（Create/Update/Read）；
4. `repository.py`（继承 `BaseRepository[Model]`，定义 `SEARCH_FIELDS`）；
5. `service.py`（注入 Repository）；
6. `api.py`（路由 + `Depends`）；
7. 在 `src/main.py` 注册路由（`/api/v1`）；
8. 在 `alembic/env.py` 导入新模型；
9. `alembic revision --autogenerate` + `alembic upgrade head`。

**RBAC 强制要求**：

1. 每个受保护接口必须声明权限码；仅 `/users/me`、`/auth/me` 例外；
2. 权限码必须来自 6.4.4/6.4.5，不得临时造码；
3. 认证失败用 401，权限不足用 403；业务规则错误用 HTTP 200 + 400/409；
4. 登录/当前身份必须返回 user/roles/permissions；
5. 创建用户必须带 `role_ids`，并与用户创建同事务；
6. 不得在日志中输出 token/密码/验证码；
7. 新增权限码时同步更新：代码常量目录、后端依赖、前端菜单/路由/按钮、种子/迁移、测试矩阵、文档。

**API 响应格式**：

```json
{"code": 200, "message": "success", "data": {}}
```

**分页响应**：

```json
{"code": 200, "message": "success", "data": {"items": [], "total": 100, "page": 1, "page_size": 20}}
```

**业务异常**：

```python
raise BizException(code=10001, message="验证码不存在或已过期")
```

### 7.2 前端开发规范

**新增页面**：

1. `app/src/pages/<module>/` 创建组件；
2. `index.ts` 导出；
3. `App.tsx` 注册路由，声明所需权限；
4. `DashboardLayout.tsx` 增加菜单项，声明所需权限。

**新增服务**：

1. `services/types/<module>.ts` 定义类型；
2. `services/mock/<module>.ts` 实现 Mock；
3. `services/api/<module>.ts` 实现 API；
4. `services/<module>.ts` 做 Mock/API 切换。

**RBAC 强制要求**：

1. 使用 `hasPermission`，禁止 `role === 'admin'`；
2. 菜单、路由、按钮使用同一权限码；
3. 无权限按钮不渲染；
4. 403 不退出登录；401 清 token 跳登录；
5. 收到 403 刷新 `/auth/me`；
6. Mock 权限数据必须使用 60 个目录码。

**文件命名**：

- 页面：PascalCase（`AgentList.tsx`）；
- 服务：camelCase（`agent.ts`）；
- 类型：camelCase（`agent.ts`）；
- 路径别名：`@/` → `app/src/`。

### 7.3 权限码新增流程

1. 确定资源与动作（如 `knowledge:export`）；
2. 加入代码常量目录（52+8 的唯一事实来源）；
3. 后端接口声明权限码；
4. 前端菜单/路由/按钮引用同一码；
5. 更新种子/迁移脚本；
6. 更新 6.5.3 映射表与 6.8 验收；
7. 补充后端权限矩阵测试与前端可见性验收。

### 7.4 文件命名与路径别名

- 后端：PEP 8 / PEP 257，类型提示，Pydantic v2，SQLAlchemy 2.0；
- 前端：ESLint 扁平配置，TypeScript 严格模式；
- 组件 PascalCase，单文件一组件；服务文件导出单例；
- 路径别名 `@/*` → `./src/*`。

---

## 8. 环境搭建

### 8.1 后端

```bash
# 1. 创建 Python 环境
conda create -n chenguang python=3.13
conda activate chenguang

# 2. 安装依赖
pip install -r requirements.txt

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env；当前 DATABASE_URL 默认 SQLite，无需 MySQL

# 4. 初始化数据库
alembic upgrade head
python init_data.py

# 5. 启动
uvicorn src.main:app --port 8080 --reload
```

当前本地默认：

- 数据库：`sqlite+aiosqlite:///./chenguang.db`；
- 缓存：fakeredis（内存，接口与 Redis 一致）；
- 对象存储：MinIO（启动时尝试创建 bucket；不可用时记录错误，不影响其他功能）。

### 8.2 前端

```bash
cd app
npm install
npm run dev

# 若本机执行策略禁用 npm.ps1
npm.cmd run dev
```

`app/.env.local`：

```env
VITE_USE_MOCK=false
VITE_API_BASE=http://localhost:8080/api/v1
```

### 8.3 一键启动

`start.bat` 负责：

1. 定位/检查 Python 环境；
2. 检查依赖；
3. 调用 `bootstrap_db.py` 引导数据库；
4. 启动后端；
5. 启动前端。

`bootstrap_db.py`：

- 数据库不存在 → `init_data.py` + `alembic stamp head`；
- 缺少 `alembic_version` → 标记或重建；
- 迁移落后 → `alembic upgrade head`；
- 迁移失败 → 备份旧库后重建。

`init_data.py`：

- 幂等写入演示数据；
- 用户/角色/权限、供应商/模型、Prompt、知识库、工具、Agent；
- 演示账号 `admin / 123456`。

### 8.4 健康检查

- 后端：`GET http://localhost:8080/health`
- 前端：浏览器访问 `http://localhost:5173`

### 8.5 演示账号

| 账号 | 密码 | 角色 | 说明 |
|---|---|---|---|
| `admin` | `123456` | admin + 超管 | 初始化脚本创建 |
| `operator` | `123456` | operator | 验收时由脚本/测试夹具创建 |
| `viewer` | `123456` | viewer | 验收时由脚本/测试夹具创建 |

### 8.6 可选基础设施

```bash
docker compose -f docker/docker-compose.yaml up -d
```

提供可选 MySQL / Redis / MinIO。当前代码默认不依赖 Docker；若切换 MySQL/Redis，需要调整 `config.py` 与 `infra/` 客户端。

---

## 9. 关键依赖清单

### 9.1 后端（Python）

| 包 | 用途 |
|---|---|
| fastapi | Web 框架 |
| uvicorn | ASGI 服务器 |
| sqlalchemy | 异步 ORM |
| aiosqlite | SQLite 异步驱动（本地默认） |
| asyncmy | MySQL 异步驱动（可选） |
| alembic | 数据库迁移 |
| pydantic / pydantic-settings | 数据校验 / 配置 |
| redis | Redis 异步客户端 |
| fakeredis | 本地内存 Redis 实现 |
| minio | 对象存储 |
| PyJWT | JWT |
| bcrypt | 密码 |
| captcha + pillow | 图片验证码 |
| loguru | 日志 |
| pytest / pytest-asyncio | 测试 |

### 9.2 前端（Node.js）

| 包 | 用途 |
|---|---|
| react / react-dom | UI |
| react-router-dom | 路由 |
| radix-ui | Shadcn 底层 |
| tailwindcss | 样式 |
| lucide-react | 图标 |
| class-variance-authority + clsx + tailwind-merge | 样式工具 |
| vite | 构建 |
| typescript | 类型 |

---

## 10. 待实现功能清单

### 10.1 后端

1. **RBAC 鉴权链路（本 V3 核心）**：6.5 全部要求，包括权限依赖、`/auth/me`、401/403、治理规则、迁移、审计日志。
2. **对话日志模块**：`/conversations` 后端接口。
3. **数据统计模块**：`/analytics`、`/dashboard` 后端接口。
4. **系统管理扩展**：API Key、审计日志、告警规则、系统配置后端接口。
5. **已知技术债**：
   - 移除 token 明文日志；
   - 清理 `user:update` 等孤儿权限；
   - operator 历史权限迁移；
   - 业务模块测试覆盖。

### 10.2 前端

1. **RBAC UI（本 V3 核心）**：身份状态、菜单过滤、路由守卫、按钮控制、403 页面。
2. 用户管理：创建用户角色必选、列表展示角色、分配角色。
3. 角色管理：系统角色标识、admin 权限只读、分配权限分组。
4. 权限管理：只读目录、编辑名称/描述、移除新增/删除。
5. 表单校验：React Hook Form + Zod（V1 遗留）。
6. 图表集成：Recharts（V1 遗留）。
7. 预留模块真实 API 对接（对话/统计/系统扩展）。

### 10.3 已知问题与技术债

| 问题 | 影响 | 处理建议 |
|---|---|---|
| V1 文档状态过时 | 误判业务模块/RBAC 完成度 | 以 V3 为准 |
| `VITE_USE_MOCK=false` 但后端缺对话/统计/工作台接口 | 页面报错 | 显示空态/占位；后续补后端 |
| Mock 角色数据使用目录外码 | Mock 与真实权限不一致 | 统一为 60 个目录码 |
| token 明文日志 | 安全风险 | V3 实现时移除 |
| operator 旧权限 | 迁移后不符合新矩阵 | 按 6.7.3 一次性升级 |
| 前端无测试运行器 | 回归依赖手工 | 后续引入 Vitest |
| `start.bat` GBK/CRLF | 改编码会破坏启动 | 保持编码与换行 |

---

## 11. API 接口规范

### 11.1 统一响应

```typescript
interface ApiResponse<T> {
  code: number       // 200 成功
  message: string
  data: T
}
```

### 11.2 分页

```typescript
interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}
```

### 11.3 业务异常与 HTTP 状态

- 业务规则错误：HTTP 200 + `code`（400/409/业务码）；
- 认证失败：HTTP 401 + code 401；
- 权限不足：HTTP 403 + code 403；
- 未捕获：HTTP 500 + code 500。

### 11.4 认证接口

**`POST /api/v1/auth/login`**

请求：

| 字段 | 类型 | 说明 |
|---|---|---|
| username | string | 用户名 |
| password | string | 密码 |
| captcha_key | string | 验证码 key |
| captcha_code | string | 验证码 |

响应：

| 字段 | 类型 | 说明 |
|---|---|---|
| access_token | string | JWT |
| token_type | string | bearer |
| user | object | id/username/email/is_superuser/is_active |
| roles | array | id/code/name |
| permissions | string[] | 权限码 |

**`GET /api/v1/captcha`**：返回 `{key, image}`（base64）。

**`POST /api/v1/captcha`**：校验验证码。

**`GET /api/v1/auth/me`**：返回 `{user, roles, permissions}`。

**`GET /api/v1/users/me`**：返回基础用户信息（兼容保留）。

### 11.5 接口总览

| 模块 | 前缀 | 接口数 | 说明 |
|---|---|---|---|
| Auth | `/api/v1/auth` | 2 | login、me |
| Captcha | `/api/v1/captcha` | 2 | 获取/校验 |
| User | `/api/v1/users` | 8 | CRUD、search、me、roles |
| Role | `/api/v1/roles` | 7 | CRUD、search、permissions |
| Permission | `/api/v1/permissions` | 4 | 列表/搜索/详情/更新 |
| Provider | `/api/v1/providers` | 6 | CRUD、test |
| Model | `/api/v1/models` | 5 | CRUD |
| Prompt | `/api/v1/prompts` | 8 | CRUD、versions、publish、rollback |
| Knowledge | `/api/v1/knowledge-bases` | 15 | CRUD、config、documents、segments、retrieval-test |
| Tool | `/api/v1/tools` | 8 | CRUD、test、enable/disable |
| Agent | `/api/v1/agents` | 10 | CRUD、start/stop、publish、versions、rollback |

> 完整权限映射见 6.5.3。V1 现有 76 个业务路由（不含 `/health`）；V3 移除 2 个权限接口、新增 1 个 `/auth/me` 后为 75 个。

### 11.6 RBAC 相关契约变更

| 变更 | 说明 |
|---|---|
| `POST /users` | 新增 `role_ids`，必填 |
| `GET /users`、`/users/search` | 返回 `roles` |
| `RoleRead` | 新增 `is_system` |
| `PermissionRead` | 新增 `module`、`is_system` |
| `POST /permissions`、`DELETE /permissions/{id}` | 移除 |
| 登录响应 | 新增 user/roles/permissions |
| `GET /auth/me` | 新增 |
| 401/403 | HTTP 状态 + code 双标识 |

### 11.7 前端 API 客户端契约

- `apiClient.get/post/put/delete`；
- 自动注入 `Authorization: Bearer <token>`；
- 自动解析 `data`；
- 401：清 token/身份，跳 `/login`；
- 403：不退出，提示，刷新身份；
- 业务码非 200/0：抛业务错误。

---

## 12. 设计文档索引

| 文件 | 内容 |
|---|---|
| `docs/PROJECT_SPEC.md` | V1 项目说明书（历史基线） |
| `docs/prd/PROJECT_PRD_V2.md` | V2 RBAC 需求（历史版本，已终审） |
| `docs/prd/PROJECT_PRD_V3.md` | V3 合并稿（本文件，统一基线） |
| `app/docs/00-架构总览.md` | 前端架构、路由、服务层、开发约定 |
| `app/docs/01-工作台.md` | 工作台设计 |
| `app/docs/02-Agent管理.md` | Agent 全生命周期 |
| `app/docs/03-模型管理.md` | 模型与供应商 |
| `app/docs/04-Prompt管理.md` | Prompt 工程 |
| `app/docs/05-知识库管理.md` | RAG 全流程 |
| `app/docs/06-工具管理.md` | 工具注册与编排 |
| `app/docs/07-对话日志.md` | 对话与链路追踪 |
| `app/docs/08-数据统计.md` | 用量、费用、效果 |
| `app/docs/09-系统管理.md` | 用户、角色、安全、审计 |
| `app/docs/10-API接口规范.md` | 完整接口定义、Mock 层、切换 |
| `docs/design/ui/ChenguangAgentDesign.md` | 设计系统说明 |
| `docs/ui/*.html` | 静态 UI 原型 |
| `docs/openapi.json` | OpenAPI 描述 |
| `docs/全模块更新后crud.json` | CRUD 数据参考 |

---

## 13. 变更记录

### 13.1 V1 变更（历史）

| 日期 | 变更 |
|---|---|
| 2026-03-19 | 前端对接真实后端（认证 + 系统管理）；JWT 注入、401 跳转、登录页、用户/角色/权限页面 |
| 2026-03-19（二） | 用户/角色/权限分页 + 权限管理完整页面；通用 Pagination 组件 |
| 2026-03-20 | 业务模块页面全面对接新 API 类型；snake_case 字段；版本回滚 |
| 2026-03-20（二） | 知识库管理完整功能（MinIO + 配置 + 分段预览 + 检索测试） |

### 13.2 V2 变更（2026-12-01）

- 新增 `docs/prd/PROJECT_PRD_V2.md`；
- 定义 52 个生效权限 + 8 个预留权限；
- 定义 admin/operator/viewer 矩阵；
- 定义 70 个接口的后端鉴权、登录身份、401/403、前端控制、迁移、验收；
- 两轮自动审核，19 项发现全部修正；
- 2026-12-02 用户终审通过。

### 13.3 V3 变更（2026-12-02）

- 合并 V1 `docs/PROJECT_SPEC.md` 与 V2 `docs/prd/PROJECT_PRD_V2.md`；
- 修正 V1 中 RBAC、业务模块、数据库/缓存、前端对接等过时状态；
- 将 V2 的 RBAC 需求完整纳入第 6 章，统一编号为 6.x；
- 补充当前代码的目录结构、业务表结构、配置与环境说明；
- 保留 V1/V2 原文件，不删除、不覆盖；
- 新增 V3 差异表、术语表、文档维护说明。

---

## 附录

### 附录 A：权限码速查（60 个）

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

### 附录 B：权限码-接口覆盖概览

| 模块 | 接口数 | 权限码数（生效） |
|---|---|---|
| 用户 | 7 | 4 |
| 角色 | 7 | 5 |
| 权限 | 4 | 2 |
| 供应商 | 6 | 5 |
| 模型 | 5 | 4 |
| Prompt | 8 | 6 |
| 知识库 | 15 | 12 |
| 工具 | 8 | 6 |
| Agent | 10 | 8 |
| **合计** | **70** | **52** |

完整映射见 6.5.3。

### 附录 C：V1 / V2 / V3 差异

| 项目 | V1 | V2 | V3 |
|---|---|---|---|
| 定位 | 项目说明书 | RBAC 增量 | 完整合并稿 |
| RBAC 状态 | 误标“已实现” | 数据+CRUD 已有，鉴权待补 | 修正状态，纳入完整需求 |
| 业务模块 | 标记待实现 | 假设已实现 | 按代码修正为基础 CRUD 已实现 |
| 数据库 | MySQL | 沿用 V1 | 当前默认 SQLite，MySQL 可选 |
| 缓存 | Redis | 沿用 V1 | 当前默认 fakeredis，Redis 可选 |
| 权限码 | 通配码 | 52+8 细粒度 | 保留 V2 |
| 接口鉴权 | 几乎为零 | 70 个接口 + 规则 | 保留 V2 |
| 前端控制 | 仅 token | 菜单/路由/按钮/403 | 保留 V2 |
| 文档关系 | 独立 | 基于 V1 的增量 | 合并 V1+V2，保留历史 |

### 附录 D：术语表

| 术语 | 说明 |
|---|---|
| RBAC | 基于角色的访问控制（Role-Based Access Control） |
| 权限码 | `资源:动作` 形式的字符串，如 `agent:create` |
| 角色 | 权限的集合；用户通过角色获得权限 |
| 超级管理员 | `is_superuser=true` 的用户，绕过所有权限校验 |
| 系统角色 | `is_system=true` 的内置角色，不可删除、code 不可改 |
| 有效权限 | 用户所有角色权限的并集 |
| 401 | 未认证/登录失效 |
| 403 | 已认证但无权限 |
| 预置权限 | 由代码常量定义、与接口静态绑定的权限 |
| 预留权限 | 后端接口未实现、仅控制前端可见性的权限码 |
| 孤儿权限 | 数据库中存在但没有接口绑定的权限码 |

### 附录 E：文档维护说明

1. **V1 / V2 保留**：`docs/PROJECT_SPEC.md` 与 `docs/prd/PROJECT_PRD_V2.md` 不删除、不覆盖，作为历史版本。
2. **V3 为统一基线**：后续开发、测试、评审以 V3 为准；V3 与 V2 冲突时，以 V3 的合并结果为准。
3. **变更流程**：需求变更先更新 V3，再同步到代码；重大变更保留变更记录。
4. **权限码变更**：按 7.3 流程执行，同步代码、数据库、前端、测试、文档。
5. **文档位置**：`docs/prd/` 存放 PRD 版本；`docs/` 存放项目级说明；`app/docs/` 存放前端设计文档。

---

**文档结束。**
