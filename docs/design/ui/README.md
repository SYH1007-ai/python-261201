# 辰光 Agent 平台 · 访问控制台（深色 UI 原型）

> **依据**：[docs/prd/PROJECT_PRD_V3.md](../../prd/PROJECT_PRD_V3.md) 6.4 / 6.5 / 6.6；[docs/design/plans/user-plan.md](../plans/user-plan.md)  
> **性质**：纯静态 HTML + CSS + JavaScript 原型，无后端、无构建步骤；数据全部为本地模拟。  
> **产物**：`index.html`、`app.html`、`assets/`、`screenshots/`。

---

## 1. 设计方向：信号室（Signal Room）

把 RBAC 想象成一座信号室：每一次进入、每一次拒绝，都是可观察的信号。视觉语言来自仪表盘、权限边界与审计脉冲，而不是通用 SaaS 卡片。

- **深蓝黑底**，不是纯黑；面板有细网格与角标，像仪器面板。
- **黄铜色**是主动控制信号；**青绿**是放行；**珊瑚**是拒绝；**紫灰**只用于自定义角色。
- 主视觉放在**权限矩阵**（类接线板的开关阵列），其余界面保持安静、紧凑。
- 文案具体、可操作，不写“欢迎回来”式空话。

## 2. 设计令牌

### 颜色

| 名称 | 值 | 用途 |
|---|---|---|
| ink-0 | `#070B10` | 页面底色 |
| ink-1 | `#0B1118` | 面板 |
| ink-2 | `#101922` | 抬升面 |
| line | `#1D2A36` | 分隔线 |
| text | `#E8EEF4` | 主文字 |
| muted | `#8D9BAA` | 次要文字 |
| brass | `#D6A15B` | 主动控制、当前身份 |
| teal | `#5FB3A8` | 允许、在线 |
| coral | `#D9776B` | 拒绝、危险 |
| violet | `#8F8FD8` | 自定义角色 |
| steel | `#7F9BB3` | 只读角色 |

### 字体

- 展示：`Fraunces` + `Noto Serif SC`（中文回退宋体）
- 界面：`IBM Plex Sans` + `Noto Sans SC`（中文回退微软雅黑）
- 数据/权限码：`IBM Plex Mono`

### 布局

- 左侧 236px 固定导航，顶部 64px 顶栏，内容区最大 1480px。
- 概览使用 7/5 非对称栅格；角色页 280px 列表 + 权限矩阵；权限目录 200px 模块索引 + 表格。
- 圆角 2px，面板用细边框与角标，不用大阴影；只有模态使用深阴影。

### 动效

- 一次性的加载编排：顶部信号线扫过 → 视图淡入 → 表格行 20ms 错峰落位。
- 角色分布条从 0 展开；权限开关 120ms 填充；模态 180ms 缩放；Toast 滑入。
- 尊重 `prefers-reduced-motion`。

## 3. 页面与跳转

| 路由 | 页面 | 所需权限 | 说明 |
|---|---|---|---|
| `index.html` | 登录 | 公开 | 账号密码 + 模拟验证码 + 快捷身份 |
| `app.html#/overview` | 访问概览 | 仅登录 | 指标、角色分布、审计流、边界测试 |
| `app.html#/users` | 用户 | `user:read` | 搜索/筛选、创建用户、分配角色、删除保护 |
| `app.html#/roles/<id>` | 角色 | `role:read` | 系统角色、权限矩阵、读依赖警告 |
| `app.html#/permissions` | 权限目录 | `permission:read` | 60 个权限码，只读 |
| `app.html#/audit` | 审计 | `audit:read` | 允许/拒绝记录 |
| 无权限路由 | 403 | — | 显示缺失权限与当前身份 |

所有跳转使用 hash，浏览器前进/后退可用；切换身份后如果当前路由越权，会立即进入 403。

## 4. 演示身份

| 身份 | 账号 | 角色 | 有效权限 |
|---|---|---|---|
| 管理员 | 陈屿 / admin | admin + 超管 | 60 / 60 |
| 运营 | 林澄 / operator | operator | 36 |
| 访客 | 周泊 / viewer | viewer | 9 |
| 无角色 | 沈知 / none | 无 | 0 |

顶栏「演示身份」切换器可实时改变菜单、按钮与路由可见性。登录页也提供四个快捷身份。

## 5. 模拟数据

- 10 个用户：管理员、运营、访客、无角色、三种自定义角色、一个禁用账号。
- 6 个角色：admin / operator / viewer + 知识库编辑 / 模型运维 / 只读审计。
- 60 个权限码：52 生效 + 8 预留，与 V3 6.4.4/6.4.5 一致。
- 12 条审计事件：允许、拒绝、权限变更、权限目录同步。
- 创建用户、分配角色、创建角色、编辑角色权限、删除用户都会更新当前页面的内存数据。

## 6. 运行与截图

直接双击 `index.html` 即可；或在本目录启动静态服务器：

```bash
npx serve .
```

截图使用 Playwright + 本机 Edge：

```bash
npx playwright screenshot --channel msedge --viewport-size "1440,1000" --full-page \
  --wait-for-timeout 1800 "file:///<absolute-path>/app.html?role=admin#/overview" screenshots/02-overview-admin.png
```

## 7. 交互演示点

1. 登录页切换四种身份，观察菜单与页面差异。
2. 以「访客」身份直接访问 `#/users`，进入 403。
3. 管理员在用户页新建用户：不选角色无法提交；列表即时出现新用户。
4. 角色页选择「运营人员」，修改权限；取消 `agent:read` 但保留 `agent:create`，保存时出现读依赖警告。可直接打开 `app.html?role=admin&demo=dependency#/roles/operator` 查看该状态。
5. 尝试删除自己或最后一个超级管理员，按钮被禁用并给出原因。
6. 权限目录只读，无新增/删除入口；点击权限码可复制。`app.html?role=admin&type=reserved#/permissions` 可只看 8 个预留权限。
7. 概览页的「边界测试」可直接尝试进入四个系统页面；访客/运营身份会看到个人化的访问边界。

## 8. 截图清单

| 文件 | 状态 |
|---|---|
| `screenshots/01-login.png` | 登录页 |
| `screenshots/02-overview-admin.png` | 管理员概览 |
| `screenshots/03-users.png` | 用户列表 |
| `screenshots/04-user-create.png` | 新建用户模态（未选角色，提交禁用） |
| `screenshots/05-roles-matrix.png` | 角色权限矩阵 |
| `screenshots/05b-dependency-warning.png` | 写权限缺少读依赖警告 |
| `screenshots/06-permissions.png` | 权限目录（全部筛选，首屏） |
| `screenshots/06b-permissions-reserved.png` | 权限目录（仅预留） |
| `screenshots/07-forbidden-viewer.png` | 访客越权 403 |
| `screenshots/08-audit.png` | 审计 |
| `screenshots/09-overview-viewer.png` | 访客个人化概览 |
| `screenshots/10-mobile-overview.png` | 移动端概览 |

## 9. 说明

- 这是**设计原型**，不连接真实后端；所有操作只修改浏览器内存。
- 登录验证码是模拟值，任意 4 位字符即可登录；快捷身份会跳过表单。
- 角色权限矩阵中的「读依赖」警告是 V3 6.4.9 的交互演示，不是真实校验。
- 预留权限（`conversation:read` 等）只用于展示，后端接口未实现。
