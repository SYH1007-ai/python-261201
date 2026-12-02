/* ============================================================
   辰光 · 访问控制台 — mock data
   All data is local to the prototype. No backend calls.
   ============================================================ */

window.CGLX = (function () {
  "use strict";

  const GROUPS = [
    { id: "system", name: "系统管理" },
    { id: "model", name: "模型与供应商" },
    { id: "prompt", name: "Prompt" },
    { id: "knowledge", name: "知识库" },
    { id: "tool", name: "工具" },
    { id: "agent", name: "Agent" },
    { id: "reserved", name: "预留" }
  ];

  function active(code, name, group, desc, bound, dependsOn) {
    return {
      code: code,
      name: name,
      group: group,
      desc: desc,
      type: "active",
      bound: bound || 0,
      dependsOn: dependsOn || []
    };
  }

  function reserved(code, name, desc) {
    return {
      code: code,
      name: name,
      group: "reserved",
      desc: desc,
      type: "reserved",
      bound: 0,
      dependsOn: []
    };
  }

  const PERMISSIONS = [
    // 系统管理 — 11
    active("user:read", "查看用户", "system", "用户列表、详情、角色列表", 4),
    active("user:create", "创建用户", "system", "新建用户，必须绑定至少一个角色", 1, ["user:read", "role:read"]),
    active("user:delete", "删除用户", "system", "删除用户，受自锁与最后超管保护", 1, ["user:read"]),
    active("user:assign_role", "分配用户角色", "system", "替换用户的角色集合", 1, ["user:read", "role:read"]),
    active("role:read", "查看角色", "system", "角色列表、详情", 3),
    active("role:create", "创建角色", "system", "新建自定义角色", 1, ["role:read"]),
    active("role:update", "修改角色", "system", "修改角色名称、描述", 1, ["role:read"]),
    active("role:delete", "删除角色", "system", "删除自定义角色", 1, ["role:read"]),
    active("role:assign_permission", "分配角色权限", "system", "替换角色的权限集合", 1, ["role:read", "permission:read"]),
    active("permission:read", "查看权限", "system", "权限列表、详情", 3),
    active("permission:update", "修改权限元信息", "system", "仅允许修改名称、描述", 1, ["permission:read"]),

    // 模型与供应商 — 9
    active("provider:read", "查看供应商", "model", "供应商列表、详情", 2),
    active("provider:create", "创建供应商", "model", "新增模型供应商", 1, ["provider:read"]),
    active("provider:update", "修改供应商", "model", "修改供应商配置", 1, ["provider:read"]),
    active("provider:delete", "删除供应商", "model", "删除供应商", 1, ["provider:read"]),
    active("provider:test", "测试供应商连接", "model", "连接测试", 1, ["provider:read"]),
    active("model:read", "查看模型", "model", "模型列表、详情", 2),
    active("model:create", "添加模型", "model", "新增模型", 1, ["model:read"]),
    active("model:update", "修改模型", "model", "修改模型配置", 1, ["model:read"]),
    active("model:delete", "删除模型", "model", "删除模型", 1, ["model:read"]),

    // Prompt — 6
    active("prompt:read", "查看 Prompt", "prompt", "列表、详情、版本列表", 3),
    active("prompt:create", "创建 Prompt", "prompt", "新建 Prompt", 1, ["prompt:read"]),
    active("prompt:update", "修改 Prompt", "prompt", "修改内容、变量", 1, ["prompt:read"]),
    active("prompt:delete", "删除 Prompt", "prompt", "删除 Prompt", 1, ["prompt:read"]),
    active("prompt:publish", "发布 Prompt", "prompt", "发布新版本", 1, ["prompt:read"]),
    active("prompt:rollback", "回滚 Prompt", "prompt", "回滚历史版本", 1, ["prompt:read"]),

    // 知识库 — 12
    active("knowledge:read", "查看知识库", "knowledge", "知识库列表、详情、文档列表", 3),
    active("knowledge:create", "创建知识库", "knowledge", "新建知识库", 1, ["knowledge:read"]),
    active("knowledge:update", "修改知识库", "knowledge", "基本信息", 1, ["knowledge:read"]),
    active("knowledge:delete", "删除知识库", "knowledge", "删除知识库", 1, ["knowledge:read"]),
    active("knowledge:config", "修改知识库配置", "knowledge", "分段策略、检索策略", 1, ["knowledge:read"]),
    active("knowledge:test", "知识库检索测试", "knowledge", "检索命中测试", 1, ["knowledge:read"]),
    active("document:upload", "上传文档", "knowledge", "向知识库上传文档", 1, ["knowledge:read"]),
    active("document:delete", "删除文档", "knowledge", "删除知识库文档", 1, ["knowledge:read"]),
    active("document:retry", "重试文档处理", "knowledge", "重试失败文档", 1, ["knowledge:read"]),
    active("segment:read", "查看分段", "knowledge", "分段列表、按文档查看分段", 2),
    active("segment:update", "编辑分段", "knowledge", "修改分段内容", 1, ["segment:read"]),
    active("segment:delete", "删除分段", "knowledge", "删除分段", 1, ["segment:read"]),

    // 工具 — 6
    active("tool:read", "查看工具", "tool", "工具列表、详情", 2),
    active("tool:create", "注册工具", "tool", "新建工具", 1, ["tool:read"]),
    active("tool:update", "修改工具", "tool", "修改工具配置", 1, ["tool:read"]),
    active("tool:delete", "删除工具", "tool", "删除工具", 1, ["tool:read"]),
    active("tool:test", "测试工具", "tool", "调用工具测试", 1, ["tool:read"]),
    active("tool:enable", "启用/禁用工具", "tool", "启用或禁用工具", 2, ["tool:read"]),

    // Agent — 8
    active("agent:read", "查看 Agent", "agent", "列表、详情、版本列表", 3),
    active("agent:create", "创建 Agent", "agent", "新建 Agent", 1, ["agent:read"]),
    active("agent:update", "修改 Agent", "agent", "修改配置", 1, ["agent:read"]),
    active("agent:delete", "删除 Agent", "agent", "删除 Agent", 1, ["agent:read"]),
    active("agent:start", "启动 Agent", "agent", "启动运行", 1, ["agent:read"]),
    active("agent:stop", "停止 Agent", "agent", "停止运行", 1, ["agent:read"]),
    active("agent:publish", "发布 Agent", "agent", "发布版本", 1, ["agent:read"]),
    active("agent:rollback", "回滚 Agent", "agent", "回滚版本", 1, ["agent:read"]),

    // 预留 — 8
    reserved("model:test", "测试模型", "预留；前端暂按 model:read 放行"),
    reserved("agent:test", "测试 Agent", "预留；前端暂按 agent:read 放行"),
    reserved("conversation:read", "查看对话日志", "预留，后端接口未实现"),
    reserved("analytics:read", "查看数据统计", "预留，后端接口未实现"),
    reserved("apikey:read", "查看 API 密钥", "预留，后端接口未实现"),
    reserved("audit:read", "查看审计日志", "预留，后端接口未实现"),
    reserved("alert:read", "查看告警规则", "预留，后端接口未实现"),
    reserved("settings:read", "查看系统配置", "预留，后端接口未实现")
  ];

  const ALL_CODES = PERMISSIONS.map((item) => item.code);
  const CODE_MAP = Object.fromEntries(PERMISSIONS.map((item) => [item.code, item]));

  const OPERATOR_CODES = [
    "provider:read", "model:read",
    "prompt:read", "prompt:create", "prompt:update", "prompt:delete", "prompt:publish", "prompt:rollback",
    "knowledge:read", "knowledge:create", "knowledge:update", "knowledge:delete", "knowledge:config", "knowledge:test",
    "document:upload", "document:delete", "document:retry",
    "segment:read", "segment:update", "segment:delete",
    "tool:read", "tool:create", "tool:update", "tool:delete", "tool:test", "tool:enable",
    "agent:read", "agent:create", "agent:update", "agent:delete", "agent:start", "agent:stop", "agent:publish", "agent:rollback",
    "conversation:read", "analytics:read"
  ];

  const VIEWER_CODES = [
    "provider:read", "model:read",
    "prompt:read",
    "knowledge:read", "segment:read",
    "tool:read",
    "agent:read",
    "conversation:read", "analytics:read"
  ];

  const KB_EDITOR_CODES = [
    "knowledge:read", "knowledge:create", "knowledge:update", "knowledge:config", "knowledge:test",
    "document:upload", "document:delete", "document:retry",
    "segment:read", "segment:update", "segment:delete"
  ];

  const MODEL_OPS_CODES = [
    "provider:read", "provider:update", "provider:test",
    "model:read", "model:update"
  ];

  const AUDITOR_CODES = ["audit:read", "analytics:read", "conversation:read"];

  const ROLES = [
    {
      id: "admin",
      name: "管理员",
      code: "admin",
      system: true,
      color: "#d6a15b",
      desc: "平台所有者，持有全部 60 项权限，并绕过权限校验。",
      permissions: ALL_CODES.slice()
    },
    {
      id: "operator",
      name: "运营人员",
      code: "operator",
      system: true,
      color: "#5fb3a8",
      desc: "业务全量操作；模型与供应商只读；无系统管理入口。",
      permissions: OPERATOR_CODES.slice()
    },
    {
      id: "viewer",
      name: "只读访客",
      code: "viewer",
      system: true,
      color: "#7f9bb3",
      desc: "业务模块只读，不持有任何写权限。",
      permissions: VIEWER_CODES.slice()
    },
    {
      id: "kb-editor",
      name: "知识库编辑",
      code: "kb_editor",
      system: false,
      color: "#8f8fd8",
      desc: "维护知识库、文档与分段，不触碰系统管理。",
      permissions: KB_EDITOR_CODES.slice()
    },
    {
      id: "model-ops",
      name: "模型运维",
      code: "model_ops",
      system: false,
      color: "#c98d6e",
      desc: "维护供应商连接与模型配置。",
      permissions: MODEL_OPS_CODES.slice()
    },
    {
      id: "auditor",
      name: "只读审计",
      code: "auditor",
      system: false,
      color: "#8aa6c2",
      desc: "查看审计、对话与统计数据，不做任何变更。",
      permissions: AUDITOR_CODES.slice()
    }
  ];

  const ROLE_MAP = Object.fromEntries(ROLES.map((role) => [role.id, role]));

  const USERS = [
    { id: "u-admin", name: "陈屿", username: "admin", email: "admin@chenguang.ai", roles: ["admin"], status: "active", lastLogin: "今天 09:42", superuser: true },
    { id: "u-lin", name: "林澄", username: "lin.cheng", email: "lin@chenguang.ai", roles: ["operator"], status: "active", lastLogin: "今天 08:15", superuser: false },
    { id: "u-zhou", name: "周泊", username: "zhou.bo", email: "zhou@chenguang.ai", roles: ["viewer"], status: "active", lastLogin: "昨天 18:20", superuser: false },
    { id: "u-shen", name: "沈知", username: "shen.zhi", email: "shen@chenguang.ai", roles: [], status: "active", lastLogin: "昨天 11:03", superuser: false },
    { id: "u-su", name: "苏晚", username: "su.wan", email: "su@chenguang.ai", roles: ["kb-editor"], status: "active", lastLogin: "今天 10:12", superuser: false },
    { id: "u-gu", name: "顾行", username: "gu.xing", email: "gu@chenguang.ai", roles: ["model-ops"], status: "active", lastLogin: "10 月 2 日 16:40", superuser: false },
    { id: "u-tang", name: "唐黎", username: "tang.li", email: "tang@chenguang.ai", roles: ["auditor"], status: "active", lastLogin: "昨天 09:27", superuser: false },
    { id: "u-xu", name: "许野", username: "xu.ye", email: "xu@chenguang.ai", roles: ["operator"], status: "active", lastLogin: "今天 07:58", superuser: false },
    { id: "u-ye", name: "叶青", username: "ye.qing", email: "ye@chenguang.ai", roles: ["viewer"], status: "active", lastLogin: "10 月 1 日 14:22", superuser: false },
    { id: "u-qin", name: "秦川", username: "qin.chuan", email: "qin@chenguang.ai", roles: ["operator"], status: "disabled", lastLogin: "9 月 28 日 19:10", superuser: false }
  ];

  const IDENTITIES = {
    admin: {
      role: "admin",
      userId: "u-admin",
      name: "陈屿",
      username: "admin",
      email: "admin@chenguang.ai",
      label: "超级管理员",
      initials: "CY"
    },
    operator: {
      role: "operator",
      userId: "u-lin",
      name: "林澄",
      username: "lin.cheng",
      email: "lin@chenguang.ai",
      label: "运营人员",
      initials: "LC"
    },
    viewer: {
      role: "viewer",
      userId: "u-zhou",
      name: "周泊",
      username: "zhou.bo",
      email: "zhou@chenguang.ai",
      label: "只读访客",
      initials: "ZB"
    },
    none: {
      role: "none",
      userId: "u-shen",
      name: "沈知",
      username: "shen.zhi",
      email: "shen@chenguang.ai",
      label: "无角色",
      initials: "SZ"
    }
  };

  const AUDIT = [
    { time: "10:42:08", actor: "陈屿", actorRole: "admin", action: "更新角色权限", target: "知识库编辑 · +3 项", result: "allow", reason: "", ip: "10.8.2.14", type: "change" },
    { time: "10:38:51", actor: "周泊", actorRole: "viewer", action: "访问用户管理", target: "GET /users", result: "deny", reason: "缺少 user:read", ip: "10.8.4.22", type: "access" },
    { time: "10:31:20", actor: "林澄", actorRole: "operator", action: "访问权限目录", target: "GET /permissions", result: "deny", reason: "缺少 permission:read", ip: "10.8.3.09", type: "access" },
    { time: "10:22:04", actor: "陈屿", actorRole: "admin", action: "创建用户", target: "苏晚 · 知识库编辑", result: "allow", reason: "", ip: "10.8.2.14", type: "change" },
    { time: "10:18:33", actor: "沈知", actorRole: "none", action: "访问工作台", target: "GET /overview", result: "allow", reason: "", ip: "10.8.5.31", type: "access" },
    { time: "10:11:47", actor: "陈屿", actorRole: "admin", action: "尝试删除自己", target: "DELETE /users/u-admin", result: "deny", reason: "不能删除当前登录用户", ip: "10.8.2.14", type: "change" },
    { time: "09:58:12", actor: "苏晚", actorRole: "kb-editor", action: "上传文档", target: "产品帮助中心 / FAQ.md", result: "allow", reason: "", ip: "10.8.6.02", type: "change" },
    { time: "09:44:26", actor: "林澄", actorRole: "operator", action: "启动 Agent", target: "智能客服助手", result: "allow", reason: "", ip: "10.8.3.09", type: "change" },
    { time: "09:30:05", actor: "系统", actorRole: "system", action: "权限目录同步", target: "60 项权限码", result: "allow", reason: "", ip: "local", type: "system" },
    { time: "09:22:41", actor: "周泊", actorRole: "viewer", action: "发布 Prompt", target: "POST /prompts/12/publish", result: "deny", reason: "缺少 prompt:publish", ip: "10.8.4.22", type: "access" },
    { time: "09:15:18", actor: "顾行", actorRole: "model-ops", action: "测试供应商连接", target: "DeepSeek", result: "allow", reason: "", ip: "10.8.7.11", type: "change" },
    { time: "09:02:53", actor: "陈屿", actorRole: "admin", action: "分配角色", target: "唐黎 · 只读审计", result: "allow", reason: "", ip: "10.8.2.14", type: "change" }
  ];

  const ROUTES = {
    overview: { label: "访问概览", permission: null, icon: "overview" },
    users: { label: "用户", permission: "user:read", icon: "users" },
    roles: { label: "角色", permission: "role:read", icon: "shield" },
    permissions: { label: "权限目录", permission: "permission:read", icon: "key" },
    audit: { label: "审计", permission: "audit:read", icon: "pulse" }
  };

  function permissionCount(roleId) {
    const role = ROLE_MAP[roleId];
    return role ? role.permissions.length : 0;
  }

  function roleUserCount(roleId) {
    return USERS.filter((user) => user.roles.includes(roleId)).length;
  }

  function groupCounts() {
    return GROUPS.map((group) => {
      const items = PERMISSIONS.filter((item) => item.group === group.id);
      return {
        id: group.id,
        name: group.name,
        count: items.length,
        bound: items.reduce((sum, item) => sum + item.bound, 0),
        active: items.filter((item) => item.type === "active").length
      };
    });
  }

  return {
    GROUPS: GROUPS,
    PERMISSIONS: PERMISSIONS,
    ALL_CODES: ALL_CODES,
    CODE_MAP: CODE_MAP,
    ROLES: ROLES,
    ROLE_MAP: ROLE_MAP,
    USERS: USERS,
    IDENTITIES: IDENTITIES,
    AUDIT: AUDIT,
    ROUTES: ROUTES,
    permissionCount: permissionCount,
    roleUserCount: roleUserCount,
    groupCounts: groupCounts
  };
})();
