/* ============================================================
   辰光 · 访问控制台 — static app
   Hash routing, role switching, mock CRUD, no backend.
   ============================================================ */

(function () {
  "use strict";

  const DATA = window.CGLX;
  if (!DATA) return;

  const ROUTES = DATA.ROUTES;
  const IDENTITIES = DATA.IDENTITIES;
  const PERMISSIONS = DATA.PERMISSIONS;
  const CODE_MAP = DATA.CODE_MAP;
  const GROUPS = DATA.GROUPS;

  const state = {
    role: "admin",
    route: "overview",
    routeParam: null,
    users: DATA.USERS.map((user) => Object.assign({}, user, { roles: user.roles.slice() })),
    roles: DATA.ROLES.map((role) => Object.assign({}, role, { permissions: role.permissions.slice() })),
    audit: DATA.AUDIT.slice(),
    selectedRoleId: "operator",
    draftRoleId: null,
    draftPermissions: new Set(),
    filters: {
      usersSearch: "",
      usersRole: "all",
      usersStatus: "all",
      permsSearch: "",
      permsModule: "all",
      permsType: "all",
      auditFilter: "all"
    },
    modal: null,
    modalTrigger: null,
    railOpen: false,
    focusAfterRender: false
  };

  const appRoot = document.getElementById("app");
  const modalRoot = document.getElementById("modal-root");
  const toastRoot = document.getElementById("toast-root");
  const railBackdrop = document.getElementById("rail-backdrop");

  const ICON_PATHS = {
    overview: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 5-5 2.2 2.2-5z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    check: '<path d="m5 13 4 4L19 7"/>',
    warning: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="1"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    filter: '<path d="M4 5h16M7 12h10M10 19h4"/>'
  };

  function icon(name, size) {
    const path = ICON_PATHS[name] || ICON_PATHS.overview;
    const px = size || 16;
    return '<svg viewBox="0 0 24 24" width="' + px + '" height="' + px + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + "</svg>";
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function parseHash() {
    const raw = (window.location.hash || "#/overview").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    const route = parts[0] || "overview";
    return {
      route: Object.prototype.hasOwnProperty.call(ROUTES, route) ? route : "overview",
      param: parts[1] || null
    };
  }

  function getQueryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function initialRole() {
    const queryRole = getQueryParam("role");
    if (queryRole && IDENTITIES[queryRole]) return queryRole;
    try {
      const stored = window.localStorage.getItem("cglx.role");
      if (stored && IDENTITIES[stored]) return stored;
    } catch (error) {
      /* storage can be blocked on file:// */
    }
    return "admin";
  }

  function identity() {
    return IDENTITIES[state.role] || IDENTITIES.admin;
  }

  function currentRole() {
    return state.role === "none" ? null : DATA.ROLE_MAP[state.role] || null;
  }

  function effectivePermissions() {
    const role = currentRole();
    return role ? role.permissions : [];
  }

  function hasPermission(code) {
    if (!code) return true;
    if (state.role === "admin") return true;
    return effectivePermissions().indexOf(code) !== -1;
  }

  function roleById(roleId) {
    return state.roles.find(function (role) { return role.id === roleId; }) || null;
  }

  function roleColor(roleId) {
    if (roleId === "none") return "#d9776b";
    if (roleId === "system") return "#5c6c7a";
    const role = roleById(roleId);
    return role ? role.color : "#7f9bb3";
  }

  function roleLabel(roleId) {
    if (roleId === "none") return "无角色";
    if (roleId === "system") return "系统";
    const role = roleById(roleId);
    return role ? role.name : roleId;
  }

  function roleUserCount(roleId) {
    return state.users.filter(function (user) { return user.roles.indexOf(roleId) !== -1; }).length;
  }

  function activeAdminCount() {
    return state.users.filter(function (user) {
      return user.roles.indexOf("admin") !== -1 && user.status === "active";
    }).length;
  }

  function isLastActiveAdmin(user) {
    return user.roles.indexOf("admin") !== -1 && user.status === "active" && activeAdminCount() <= 1;
  }

  function filteredUsers() {
    const f = state.filters;
    const query = f.usersSearch.trim().toLowerCase();
    return state.users.filter(function (user) {
      const haystack = (user.name + " " + user.username + " " + user.email).toLowerCase();
      const matchQuery = !query || haystack.indexOf(query) !== -1;
      const matchRole = f.usersRole === "all"
        ? true
        : f.usersRole === "none"
          ? user.roles.length === 0
          : user.roles.indexOf(f.usersRole) !== -1;
      const matchStatus = f.usersStatus === "all" || user.status === f.usersStatus;
      return matchQuery && matchRole && matchStatus;
    });
  }

  function filteredPermissions() {
    const f = state.filters;
    const query = f.permsSearch.trim().toLowerCase();
    return PERMISSIONS.filter(function (permission) {
      const haystack = (permission.code + " " + permission.name + " " + permission.desc).toLowerCase();
      const matchQuery = !query || haystack.indexOf(query) !== -1;
      const matchModule = f.permsModule === "all" || permission.group === f.permsModule;
      const matchType = f.permsType === "all" || permission.type === f.permsType;
      return matchQuery && matchModule && matchType;
    });
  }

  function filteredAudit() {
    const filter = state.filters.auditFilter;
    if (filter === "allow") return state.audit.filter(function (event) { return event.result === "allow"; });
    if (filter === "deny") return state.audit.filter(function (event) { return event.result === "deny"; });
    if (filter === "change") return state.audit.filter(function (event) { return event.type === "change"; });
    return state.audit;
  }

  function groupName(groupId) {
    const group = GROUPS.find(function (item) { return item.id === groupId; });
    return group ? group.name : groupId;
  }

  function renderRoleTag(roleId) {
    return '<span class="role-tag"><span class="role-dot" style="--role-color:' + roleColor(roleId) + '"></span>' + esc(roleLabel(roleId)) + "</span>";
  }

  function renderUserRoles(user) {
    if (!user.roles.length) {
      return '<span class="role-tag is-empty">未授权</span>';
    }
    return user.roles.map(renderRoleTag).join("");
  }

  function renderStatus(status) {
    if (status === "disabled") {
      return '<span class="status-tag is-disabled"><span class="dot"></span>已禁用</span>';
    }
    return '<span class="status-tag"><span class="dot"></span>启用</span>';
  }

  function renderAuditResult(event) {
    const cls = event.result === "allow" ? "is-allow" : "is-deny";
    const label = event.result === "allow" ? "允许" : "拒绝";
    return '<span class="audit-result ' + cls + '"><span class="result-dot"></span>' + label + "</span>";
  }

  function renderPageHead(kicker, title, lede, actions) {
    return '<div class="page-head"><div><p class="page-kicker">' + esc(kicker) + '</p><h1 class="page-title">' + esc(title) + '</h1><p class="page-lede">' + esc(lede) + '</p></div><div class="page-actions">' + (actions || "") + "</div></div>";
  }

  /* ---------- shell ---------- */

  function renderRail(route) {
    const nav = Object.keys(ROUTES).filter(function (key) {
      return hasPermission(ROUTES[key].permission);
    });
    const navHtml = nav.map(function (key) {
      const meta = ROUTES[key];
      const active = key === route;
      return '<a class="nav-item' + (active ? " is-active" : "") + '" href="#/' + key + '"' + (active ? ' aria-current="page"' : "") + ">" + icon(meta.icon, 17) + "<span>" + esc(meta.label) + "</span></a>";
    }).join("");
    const hiddenCount = Object.keys(ROUTES).length - nav.length;
    return '<aside class="rail" aria-label="主导航">'
      + '<div class="rail-brand">'
      + '<svg class="rail-mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M20 4.5v8.2M34.8 12.5l-7 4.1M34.8 27.5l-7-4.1M20 35.5v-8.2M5.2 27.5l7-4.1M5.2 12.5l7 4.1" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><circle cx="20" cy="20" r="2.6" fill="currentColor"/></svg>'
      + '<div><div class="rail-name">辰光</div><div class="rail-sub mono">ACCESS CONTROL</div></div>'
      + "</div>"
      + '<nav class="rail-nav">'
      + '<div class="nav-group"><div class="nav-group-label">访问控制</div>' + navHtml + "</div>"
      + (hiddenCount > 0 ? '<div class="nav-note">当前身份隐藏了 ' + hiddenCount + " 个系统入口。</div>" : "")
      + '<div class="nav-note">本原型聚焦访问控制；Agent、知识库、模型等业务页面未展开。</div>'
      + "</nav>"
      + '<div class="rail-foot">'
      + '<div class="rail-status"><span class="live-dot"></span><span>策略引擎在线</span><span class="mono">60 codes</span></div>'
      + '<div class="rail-version"><span>LOCAL / V3.0</span><span>RBAC</span></div>'
      + '<a class="logout-link" href="index.html">' + icon("logout", 13) + "退出登录</a>"
      + "</div></aside>";
  }

  function renderTopbar(route) {
    const ident = identity();
    const roleButtons = [
      ["admin", "管理员"],
      ["operator", "运营"],
      ["viewer", "访客"],
      ["none", "无角色"]
    ].map(function (pair) {
      const active = state.role === pair[0];
      return '<button type="button" class="identity-btn' + (active ? " is-active" : "") + '" data-role-switch="' + pair[0] + '" aria-pressed="' + active + '">' + pair[1] + "</button>";
    }).join("");
    const options = [
      ["admin", "管理员"],
      ["operator", "运营"],
      ["viewer", "访客"],
      ["none", "无角色"]
    ].map(function (pair) {
      return '<option value="' + pair[0] + '"' + (state.role === pair[0] ? " selected" : "") + ">" + pair[1] + "</option>";
    }).join("");
    return '<header class="topbar">'
      + '<div class="topbar-left">'
      + '<button type="button" class="mobile-menu" data-action="toggle-rail" aria-label="打开导航" aria-expanded="' + state.railOpen + '">' + icon("menu", 17) + "</button>"
      + '<div class="breadcrumb"><span>访问控制</span><span class="sep">/</span><span class="current">' + esc(ROUTES[route].label) + "</span></div>"
      + "</div>"
      + '<div class="topbar-right">'
      + '<div class="identity-switch-wrap"><span class="identity-switch-label">演示身份</span><div class="identity-switch" role="group" aria-label="切换演示身份">' + roleButtons + "</div></div>"
      + '<select class="mobile-role" id="mobile-role-select" aria-label="切换演示身份">' + options + "</select>"
      + '<div class="identity-user"><div class="avatar" aria-hidden="true">' + esc(ident.initials) + '</div><div class="user-meta"><div class="user-name">' + esc(ident.name) + '</div><div class="user-role">' + esc(ident.label) + "</div></div></div>"
      + "</div></header>";
  }

  function renderSignalStrip() {
    return '<div class="signal-strip"><div class="signal-left"><span class="live-dot"></span><span>策略引擎在线</span></div><div class="signal-line"></div><div class="signal-right">60 codes / 70 endpoints / 52 active</div></div>';
  }

  function render() {
    const route = state.route;
    const meta = ROUTES[route];
    const allowed = hasPermission(meta.permission);
    const viewHtml = allowed ? renderView(route) : renderForbidden(meta);
    appRoot.innerHTML = '<div class="app-shell">' + renderRail(route) + '<div class="app-main">' + renderTopbar(route) + renderSignalStrip() + '<main id="view" class="view is-enter" tabindex="-1">' + viewHtml + "</main></div></div>";
    applyRailState();
    renderModal();
    if (state.focusAfterRender) {
      state.focusAfterRender = false;
      const view = document.getElementById("view");
      if (view) view.focus({ preventScroll: true });
    }
  }

  function applyRailState() {
    const rail = document.querySelector(".rail");
    if (rail) rail.classList.toggle("is-open", state.railOpen);
    if (railBackdrop) railBackdrop.hidden = !state.railOpen;
    const menu = document.querySelector('[data-action="toggle-rail"]');
    if (menu) menu.setAttribute("aria-expanded", String(state.railOpen));
  }

  /* ---------- overview ---------- */

  function boundaryItemsHtml() {
    return [
      ["users", "用户管理", "user:read"],
      ["roles", "角色管理", "role:read"],
      ["permissions", "权限目录", "permission:read"],
      ["audit", "审计", "audit:read"]
    ].map(function (item) {
      const allowed = hasPermission(item[2]);
      return '<div class="boundary-row"><a class="boundary-link" href="#/' + item[0] + '"><span class="boundary-name">' + esc(item[1]) + '</span><span class="boundary-perm">' + esc(item[2]) + '</span><span class="boundary-status ' + (allowed ? "is-allow" : "is-deny") + '">' + (allowed ? "可进入" : "会被拒绝") + "</span></a></div>";
    }).join("");
  }

  function renderOverview() {
    if (!hasPermission("user:read") && !hasPermission("role:read") && !hasPermission("permission:read") && !hasPermission("audit:read")) {
      return renderPersonalOverview();
    }
    const ident = identity();
    const role = currentRole();
    const perms = effectivePermissions();
    const noRoleCount = state.users.filter(function (user) { return user.roles.length === 0; }).length;
    const deniedCount = state.audit.filter(function (event) { return event.result === "deny"; }).length;
    const distribution = [
      { id: "admin", name: "管理员", count: roleUserCount("admin"), color: "#d6a15b" },
      { id: "operator", name: "运营", count: roleUserCount("operator"), color: "#5fb3a8" },
      { id: "viewer", name: "访客", count: roleUserCount("viewer"), color: "#7f9bb3" },
      { id: "custom", name: "自定义", count: state.users.filter(function (user) {
        return user.roles.some(function (rid) { const r = roleById(rid); return r && !r.system; });
      }).length, color: "#8f8fd8" },
      { id: "none", name: "无角色", count: noRoleCount, color: "#d9776b" }
    ];
    const maxDistribution = Math.max.apply(null, distribution.map(function (item) { return item.count; }).concat([1]));
    const roleBars = distribution.map(function (item) {
      return '<div class="role-row"><div class="role-name"><span class="role-dot" style="--role-color:' + item.color + '"></span>' + esc(item.name) + '</div><div class="role-track"><div class="role-fill" style="--w:' + Math.round(item.count / maxDistribution * 100) + '%;--role-color:' + item.color + '"></div></div><div class="role-count">' + item.count + "</div></div>";
    }).join("");
    const groups = DATA.groupCounts();
    const moduleBars = groups.filter(function (group) { return group.id !== "reserved"; }).map(function (group) {
      return '<div class="module-row"><span>' + esc(group.name) + '</span><div class="module-track"><div class="module-fill" style="--w:' + Math.round(group.count / 12 * 100) + '%"></div></div><span class="module-count">' + group.count + "</span></div>";
    }).join("");
    const auditRows = state.audit.slice(0, 6).map(function (event) {
      return '<div class="audit-row"><span class="audit-time">' + esc(event.time) + '</span><span class="audit-actor">' + esc(event.actor) + '</span><div class="audit-main">' + esc(event.action) + ' <span class="target">' + esc(event.target) + '</span></div>' + renderAuditResult(event) + "</div>";
    }).join("");
    const sampleCodes = perms.slice(0, 4).map(function (code) { return '<span class="perm-chip">' + esc(code) + "</span>"; }).join("");
    const permissionCells = PERMISSIONS.map(function (permission, index) {
      return '<span class="pf-cell' + (permission.type === "reserved" ? " is-reserved" : "") + '" title="' + esc(permission.code) + '" style="--i:' + index + '"></span>';
    }).join("");
    const unassigned = state.users.filter(function (user) { return user.roles.length === 0; });
    const unassignedHtml = unassigned.length
      ? unassigned.map(function (user) {
        return '<div class="unassigned-row"><div class="user-cell"><div class="avatar-sm" aria-hidden="true">' + esc(user.name.slice(0, 1)) + '</div><div><div class="user-cell-name">' + esc(user.name) + '</div><div class="user-cell-handle">' + esc(user.username) + '</div></div></div>' + (hasPermission("user:assign_role") ? '<button type="button" class="btn btn-quiet" data-action="open-assign" data-id="' + esc(user.id) + '">分配角色</button>' : '<span class="status-tag is-disabled"><span class="dot"></span>未授权</span>') + '</div>';
      }).join("")
      : '<div class="empty-state"><strong>所有账户都已授权。</strong>没有无角色用户。</div>';
    const identityNote = state.role === "admin"
      ? "admin 角色始终拥有全部 60 项权限，不可裁剪。"
      : "当前身份没有系统管理权限；用户、角色、权限目录会返回 403。";
    const auditLink = hasPermission("audit:read")
      ? '<a class="btn btn-ghost" href="#/audit">' + icon("pulse", 14) + "查看审计</a>"
      : "";

    return renderPageHead(
      "ACCESS / OVERVIEW",
      "访问概览",
      "看清谁可以进入什么，再决定是否放行。切换右上角的演示身份，菜单、路由与按钮会一起变化。",
      auditLink
    )
      + '<div class="metric-strip">'
      + '<div class="metric"><div class="metric-label">用户</div><div class="metric-value">' + state.users.length + '</div><div class="metric-note">' + noRoleCount + " 个未授权</div></div>"
      + '<div class="metric"><div class="metric-label">角色</div><div class="metric-value">' + state.roles.length + '</div><div class="metric-note">3 个系统角色</div></div>'
      + '<div class="metric"><div class="metric-label">权限码</div><div class="metric-value">' + PERMISSIONS.length + '</div><div class="metric-note">52 生效 · 8 预留</div></div>'
      + '<div class="metric"><div class="metric-label">最近 24h 拒绝</div><div class="metric-value">' + deniedCount + '</div><div class="metric-note"><span class="down">最近一次 10:38</span></div></div>'
      + "</div>"
      + '<div class="overview-grid">'
      + '<div class="overview-main">'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">角色分布</div><div class="panel-sub">按当前账户的角色归属统计</div></div><span class="panel-sub mono">' + state.users.length + ' users</span></div><div class="panel-body"><div class="role-bars">' + roleBars + '</div><div class="role-legend"><span>系统角色 3</span><span>自定义角色 3</span><span>未授权 ' + noRoleCount + '</span></div></div></section>'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">最近审计</div><div class="panel-sub">允许与拒绝都会留下信号</div></div><a class="panel-link" href="#/audit">查看全部 ' + icon("arrow", 12) + '</a></div><div class="panel-body"><div class="audit-stream">' + auditRows + '</div></div></section>'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">边界测试</div><div class="panel-sub">以当前身份直接尝试进入</div></div></div><div class="panel-body"><div class="boundary-list">' + boundaryItemsHtml() + '</div></div></section>'
      + '</div>'
      + '<div class="overview-side">'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">当前身份</div><div class="panel-sub">身份切换会立即影响入口</div></div><span class="role-badge ' + (state.role === "admin" ? "is-system" : "is-custom") + '">' + esc(ident.label) + '</span></div><div class="panel-body"><div class="identity-role">' + esc(role ? role.name : "无角色") + '</div><div class="identity-code">' + esc(role ? role.code : "none") + '</div><div class="identity-stat"><strong>' + perms.length + '</strong><span>项有效权限 / 共 60 项</span></div><div class="perm-chips">' + (sampleCodes || '<span class="perm-chip">没有业务权限</span>') + '</div><div class="boundary-note">' + icon("lock", 14) + '<span>' + esc(identityNote) + '</span></div></div></section>'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">权限覆盖</div><div class="panel-sub">52 生效 · 8 预留 · 70 接口已绑定</div></div></div><div class="panel-body"><div class="pf-mini">' + permissionCells + '</div><div class="pf-legend"><span>生效权限</span><span>预留权限</span></div><div class="module-bars">' + moduleBars + '</div></div></section>'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">未授权账户</div><div class="panel-sub">没有角色，只能进入工作台与个人中心</div></div><span class="panel-sub mono">' + unassigned.length + ' 个</span></div><div class="panel-body">' + unassignedHtml + '</div></section>'
      + '</div></div>';
  }

  function renderPersonalOverview() {
    const ident = identity();
    const role = currentRole();
    const perms = effectivePermissions();
    const hiddenRoutes = Object.keys(ROUTES).filter(function (key) { return !hasPermission(ROUTES[key].permission); });
    const visibleRoutes = Object.keys(ROUTES).filter(function (key) { return hasPermission(ROUTES[key].permission); });
    const myDenials = state.audit.filter(function (event) { return event.actor === ident.name && event.result === "deny"; });
    const deniedHtml = myDenials.length
      ? myDenials.map(function (event) {
        return '<div class="audit-row"><span class="audit-time">' + esc(event.time) + '</span><span class="audit-actor">' + esc(event.actor) + '</span><div class="audit-main">' + esc(event.action) + ' <span class="target">' + esc(event.target) + '</span>' + (event.reason ? '<span class="reason" style="display:block;color:var(--coral);font-size:9.5px">' + esc(event.reason) + '</span>' : '') + '</div>' + renderAuditResult(event) + '</div>';
      }).join("")
      : '<div class="empty-state"><strong>最近没有拒绝记录。</strong>当前身份的操作都在权限边界内。</div>';
    const cells = PERMISSIONS.map(function (permission) {
      const on = perms.indexOf(permission.code) !== -1;
      return '<span class="pf-cell' + (on ? "" : " is-off") + '"></span>';
    }).join("");
    const chips = perms.length
      ? perms.map(function (code) { return '<span class="perm-chip">' + esc(code) + '</span>'; }).join("")
      : '<span class="perm-chip">没有业务权限</span>';
    const roleName = role ? role.name : "无角色";
    const roleCode = role ? role.code : "none";
    return renderPageHead(
      "ACCESS / MY BOUNDARY",
      "访问概览",
      "当前身份只看到自己的访问边界。系统管理数据不会出现在这里；切换到管理员可查看平台概览。",
      '<span class="role-badge is-system">仅登录可访问</span>'
    )
      + '<div class="metric-strip">'
      + '<div class="metric"><div class="metric-label">有效权限</div><div class="metric-value">' + perms.length + '</div><div class="metric-note">共 60 项目录权限</div></div>'
      + '<div class="metric"><div class="metric-label">可访问入口</div><div class="metric-value">' + visibleRoutes.length + '</div><div class="metric-note">本原型仅展开访问控制</div></div>'
      + '<div class="metric"><div class="metric-label">隐藏入口</div><div class="metric-value">' + hiddenRoutes.length + '</div><div class="metric-note">系统管理入口已隐藏</div></div>'
      + '<div class="metric"><div class="metric-label">当前角色</div><div class="metric-value is-text">' + esc(roleName) + '</div><div class="metric-note mono">' + esc(roleCode) + '</div></div>'
      + '</div>'
      + '<div class="overview-grid"><div class="overview-main">'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">边界测试</div><div class="panel-sub">以当前身份直接尝试进入</div></div><span class="panel-sub mono">' + hiddenRoutes.length + ' hidden</span></div><div class="panel-body"><div class="boundary-list">' + boundaryItemsHtml() + '</div><div class="boundary-note" style="margin-top:12px">' + icon("lock", 14) + '<span>系统管理入口已按权限隐藏；直接输入地址也会进入 403。</span></div></div></section>'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">我的拒绝记录</div><div class="panel-sub">只显示与当前身份相关的拒绝信号</div></div></div><div class="panel-body"><div class="audit-stream">' + deniedHtml + '</div></div></section>'
      + '</div><div class="overview-side">'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">当前身份</div><div class="panel-sub">身份切换会立即影响入口</div></div><span class="role-badge is-custom">' + esc(ident.label) + '</span></div><div class="panel-body"><div class="identity-role">' + esc(roleName) + '</div><div class="identity-code">' + esc(roleCode) + '</div><div class="identity-stat"><strong>' + perms.length + '</strong><span>项有效权限 / 共 60 项</span></div><div class="boundary-note">' + icon("lock", 14) + '<span>当前身份没有系统管理权限；用户、角色、权限目录与审计会返回 403。</span></div></div></section>'
      + '<section class="panel ticks"><div class="panel-head"><div><div class="panel-title">你的有效权限</div><div class="panel-sub">多角色权限并集 · 仅显示当前身份</div></div></div><div class="panel-body"><div class="pf-mini">' + cells + '</div><div class="pf-legend"><span>你的权限</span><span>未授予</span></div><div class="perm-chips" style="margin-top:12px">' + chips + '</div></div></section>'
      + '</div></div>';
  }

  /* ---------- users ---------- */

  function renderUserRows(users) {
    if (!users.length) {
      return '<tr><td colspan="6"><div class="empty-state"><strong>没有找到匹配的用户。</strong>清除筛选，或新建一个用户。</div></td></tr>';
    }
    const me = identity().userId;
    const lastAdminCount = activeAdminCount();
    return users.map(function (user, index) {
      const isSelf = user.id === me;
      const isLastAdmin = user.roles.indexOf("admin") !== -1 && user.status === "active" && lastAdminCount <= 1;
      const deleteDisabled = isSelf || isLastAdmin;
      const deleteTitle = isSelf ? "不能删除当前登录用户" : isLastAdmin ? "系统必须保留至少一个超级管理员" : "删除用户";
      const roleNote = user.roles.length === 0 ? '<div class="row-note is-warn">仅工作台与个人中心可用</div>' : "";
      const selfNote = isSelf ? ' · <span style="color:var(--brass)">当前登录</span>' : "";
      return '<tr style="--i:' + Math.min(index, 8) + '">'
        + '<td><div class="user-cell"><div class="avatar-sm" aria-hidden="true">' + esc(user.name.slice(0, 1)) + '</div><div><div class="user-cell-name">' + esc(user.name) + '</div><div class="user-cell-handle">' + esc(user.username) + selfNote + "</div></div></div></td>"
        + '<td class="col-mail mail-cell">' + esc(user.email) + "</td>"
        + '<td><div class="role-tags">' + renderUserRoles(user) + "</div>" + roleNote + "</td>"
        + '<td>' + renderStatus(user.status) + "</td>"
        + '<td class="col-login" style="color:var(--faint);font-family:var(--font-mono);font-size:10px">' + esc(user.lastLogin) + "</td>"
        + '<td><div class="row-actions">'
        + '<button type="button" class="btn btn-quiet" data-action="open-assign" data-id="' + esc(user.id) + '"' + (hasPermission("user:assign_role") ? "" : " disabled") + ">分配角色</button>"
        + '<button type="button" class="btn btn-danger btn-quiet" data-action="delete-user" data-id="' + esc(user.id) + '"' + (deleteDisabled || !hasPermission("user:delete") ? " disabled" : "") + ' title="' + esc(deleteTitle) + '">删除</button>'
        + "</div></td></tr>";
    }).join("");
  }

  function renderUsers() {
    const users = filteredUsers();
    const noRoleCount = state.users.filter(function (user) { return user.roles.length === 0; }).length;
    const canCreate = hasPermission("user:create");
    const roleChips = ['<button type="button" class="chip-btn' + (state.filters.usersRole === "all" ? " is-active" : "") + '" data-filter-role="all">全部</button>']
      .concat(state.roles.map(function (role) {
        return '<button type="button" class="chip-btn' + (state.filters.usersRole === role.id ? " is-active" : "") + '" data-filter-role="' + esc(role.id) + '">' + esc(role.name) + "</button>";
      }))
      .concat(['<button type="button" class="chip-btn' + (state.filters.usersRole === "none" ? " is-active" : "") + '" data-filter-role="none">无角色</button>'])
      .join("");
    const statusChips = [
      ["all", "全部"],
      ["active", "启用"],
      ["disabled", "禁用"]
    ].map(function (pair) {
      return '<button type="button" class="chip-btn' + (state.filters.usersStatus === pair[0] ? " is-active" : "") + '" data-filter-status="' + pair[0] + '">' + pair[1] + "</button>";
    }).join("");

    return renderPageHead(
      "ACCESS / USERS",
      "用户",
      state.users.length + " 个账户 · " + noRoleCount + " 个未授权。新建用户必须绑定角色；删除自己或最后一位超管会被拒绝。",
      canCreate ? '<button type="button" class="btn btn-primary" data-action="open-create-user">' + icon("plus", 14) + "新建用户</button>" : ""
    )
      + '<div class="filter-bar">'
      + '<label class="search-field">' + icon("search", 14) + '<input type="search" data-filter="users-search" value="' + esc(state.filters.usersSearch) + '" placeholder="搜索姓名、用户名、邮箱" aria-label="搜索用户"></label>'
      + '<span class="filter-label">角色</span><div class="filter-chips" aria-label="按角色筛选">' + roleChips + "</div>"
      + '<span class="filter-label">状态</span><div class="filter-chips" aria-label="按状态筛选">' + statusChips + "</div>"
      + '<span class="result-count" data-count="users">' + users.length + " / " + state.users.length + " 个账户</span>"
      + "</div>"
      + '<section class="panel ticks"><div class="table-wrap"><table class="data-table"><thead><tr><th>用户</th><th class="col-mail">邮箱</th><th>角色</th><th>状态</th><th class="col-login">最近登录</th><th style="text-align:right">操作</th></tr></thead><tbody id="users-table-body">' + renderUserRows(users) + "</tbody></table></div></section>";
  }

  function updateUsersTable() {
    const users = filteredUsers();
    const body = document.getElementById("users-table-body");
    if (body) body.innerHTML = renderUserRows(users);
    const count = document.querySelector('[data-count="users"]');
    if (count) count.textContent = users.length + " / " + state.users.length + " 个账户";
  }

  /* ---------- roles ---------- */

  function renderRoleList() {
    return state.roles.map(function (role) {
      const active = role.id === state.selectedRoleId;
      return '<a class="role-item' + (active ? " is-active" : "") + '" href="#/roles/' + esc(role.id) + '" data-role-item="' + esc(role.id) + '">'
        + '<span class="role-item-head"><span class="role-dot" style="--role-color:' + role.color + '"></span><span class="role-item-name">' + esc(role.name) + '</span><span class="role-item-code">' + esc(role.code) + "</span></span>"
        + '<span class="role-item-meta"><span data-role-perm-count="' + esc(role.id) + '">' + role.permissions.length + ' 项权限</span><span>' + roleUserCount(role.id) + " 个用户</span></span></a>";
    }).join("");
  }

  function renderMatrixRow(permission, role) {
    const checked = state.draftPermissions.has(permission.code);
    const disabled = role.id === "admin";
    const typeLabel = permission.type === "reserved" ? "预留" : permission.dependsOn.length ? "写" : "读";
    const typeClass = permission.type === "reserved" ? " is-reserved" : permission.dependsOn.length ? " is-write" : "";
    return '<div class="matrix-row"><button type="button" class="matrix-toggle" role="switch" aria-checked="' + checked + '" data-action="toggle-permission" data-code="' + esc(permission.code) + '"' + (disabled ? " disabled" : "") + ' aria-label="切换 ' + esc(permission.code) + '"></button><span><span class="matrix-code">' + esc(permission.code) + '</span><span class="matrix-name">' + esc(permission.name) + '</span></span><span class="matrix-type' + typeClass + '">' + typeLabel + "</span></div>";
  }

  function renderRoleDetail(role) {
    const activeTotal = PERMISSIONS.filter(function (p) { return p.type === "active"; }).length;
    const draftSize = state.draftPermissions.size;
    const isAdminRole = role.id === "admin";
    const groupsHtml = GROUPS.map(function (group) {
      const items = PERMISSIONS.filter(function (p) { return p.group === group.id; });
      if (!items.length) return "";
      return '<div class="matrix-module"><div class="matrix-module-head"><span class="matrix-module-title">' + esc(group.name) + '</span><span class="matrix-module-count">' + items.length + "</span></div>" + items.map(function (permission) { return renderMatrixRow(permission, role); }).join("") + "</div>";
    }).join("");
    const deleteDisabled = role.system;
    const systemNote = role.system
      ? '<div class="role-lock-note">' + icon("lock", 14) + "<span>" + (isAdminRole ? "admin 角色始终拥有全部 60 项权限，不可裁剪。" : "系统角色可以由超级管理员调整权限，但角色本身不可删除。") + "</span></div>"
      : "";
    const editNote = isAdminRole
      ? '<span class="matrix-actions-note">' + icon("lock", 13) + " admin 权限已锁定</span>"
      : '<span class="matrix-actions-note">写权限必须同时保留对应读取权限；保存后下一次请求生效。</span>';
    const actionButtons = isAdminRole
      ? '<div class="matrix-actions-buttons"><button type="button" class="btn" disabled>已锁定</button></div>'
      : '<div class="matrix-actions-buttons"><button type="button" class="btn btn-quiet" data-action="select-all-permissions">全选</button><button type="button" class="btn btn-quiet" data-action="clear-permissions">清空</button><button type="button" class="btn btn-quiet" data-action="reset-permissions">撤销</button><button type="button" class="btn btn-primary" data-action="save-permissions">' + icon("check", 13) + "保存权限</button></div>";

    return '<div class="role-detail-head"><div class="role-head-main"><div class="role-title-line"><span class="role-title">' + esc(role.name) + '</span><span class="role-code">' + esc(role.code) + '</span><span class="role-badge ' + (role.system ? "is-system" : "is-custom") + '">' + (role.system ? "系统角色" : "自定义") + '</span></div><p class="role-desc">' + esc(role.desc) + "</p></div><div class=\"role-actions\"><button type=\"button\" class=\"btn btn-ghost\" data-action=\"delete-role\" data-id=\"" + esc(role.id) + '"' + (deleteDisabled ? " disabled title=\"系统内置角色不可删除\"" : "") + ">" + icon("close", 13) + "删除角色</button></div></div>"
      + '<div class="role-summary"><span class="summary-count" data-role-summary-count>' + draftSize + ' / ' + PERMISSIONS.length + '</span><div class="summary-bar"><div class="summary-fill" data-role-summary-bar style="--w:' + Math.round(draftSize / PERMISSIONS.length * 100) + '%"></div></div><span class="summary-meta">生效 ' + activeTotal + ' · 预留 ' + (PERMISSIONS.length - activeTotal) + '</span></div>'
      + '<div class="matrix-warning" id="matrix-warning" hidden>' + icon("warning", 14) + "<span id=\"matrix-warning-text\"></span></div>"
      + '<div class="matrix-body"><div class="matrix-grid">' + groupsHtml + "</div>" + systemNote + "</div>"
      + '<div class="matrix-actions">' + editNote + actionButtons + "</div>";
  }

  function renderRoles() {
    let selected = roleById(state.routeParam) || roleById(state.selectedRoleId) || roleById("operator") || state.roles[0];
    if (!selected) {
      return renderPageHead("ACCESS / ROLES", "角色", "当前没有可展示的角色。", "");
    }
    state.selectedRoleId = selected.id;
    if (state.draftRoleId !== selected.id) {
      state.draftRoleId = selected.id;
      state.draftPermissions = new Set(selected.permissions);
    }
    const canCreate = hasPermission("role:create");
    return renderPageHead(
      "ACCESS / ROLES",
      "角色",
      "系统角色不可删除；admin 权限不可裁剪。权限码与接口静态绑定，写权限必须保留读⁠取依赖。",
      canCreate ? '<button type="button" class="btn btn-primary" data-action="open-create-role">' + icon("plus", 14) + "新建角色</button>" : ""
    )
      + '<div class="roles-layout"><section class="panel ticks role-list-panel"><div class="panel-head"><div><div class="panel-title">角色列表</div><div class="panel-sub">' + state.roles.length + " 个角色</div></div></div><div class=\"role-list\">" + renderRoleList() + "</div></section>"
      + '<section class="panel ticks role-detail" id="role-detail">' + renderRoleDetail(selected) + "</section></div>";
  }

  function validateDraft(draft) {
    const missing = [];
    draft.forEach(function (code) {
      const permission = CODE_MAP[code];
      if (!permission) return;
      permission.dependsOn.forEach(function (dependency) {
        if (!draft.has(dependency)) {
          missing.push(code + " 需要 " + dependency);
        }
      });
    });
    return missing;
  }

  function updateMatrixFeedback() {
    const role = roleById(state.selectedRoleId);
    if (!role) return;
    const missing = validateDraft(state.draftPermissions);
    const warning = document.getElementById("matrix-warning");
    const warningText = document.getElementById("matrix-warning-text");
    if (warning && warningText) {
      warning.hidden = missing.length === 0;
      warningText.textContent = missing.length ? "缺少读取依赖：" + missing.join("；") + "。补齐后才能保存。" : "";
    }
    const summaryCount = document.querySelector("[data-role-summary-count]");
    const summaryBar = document.querySelector("[data-role-summary-bar]");
    if (summaryCount) summaryCount.textContent = state.draftPermissions.size + " / " + PERMISSIONS.length;
    if (summaryBar) summaryBar.style.setProperty("--w", Math.round(state.draftPermissions.size / PERMISSIONS.length * 100) + "%");
    const saveButton = document.querySelector('[data-action="save-permissions"]');
    if (saveButton) {
      saveButton.disabled = missing.length > 0;
      saveButton.title = missing.length ? "先补齐读取依赖" : "保存权限";
    }
  }

  function refreshRoleDetail() {
    const role = roleById(state.selectedRoleId);
    const detail = document.getElementById("role-detail");
    if (role && detail) detail.innerHTML = renderRoleDetail(role);
    updateMatrixFeedback();
  }

  function refreshRoleList() {
    const list = document.querySelector(".role-list");
    if (list) list.innerHTML = renderRoleList();
  }

  /* ---------- permissions ---------- */

  function renderPermissionRows(permissions) {
    if (!permissions.length) {
      return '<tr><td colspan="6"><div class="empty-state"><strong>没有找到匹配的权限码。</strong>清除筛选，或切换模块。</div></td></tr>';
    }
    return permissions.map(function (permission, index) {
      return '<tr style="--i:' + Math.min(index, 10) + '"><td><div class="perm-code-cell"><span class="perm-code">' + esc(permission.code) + '</span><button type="button" class="copy-btn" data-action="copy-code" data-code="' + esc(permission.code) + '" aria-label="复制 ' + esc(permission.code) + '">' + icon("copy", 12) + "</button></div></td><td>" + esc(permission.name) + '</td><td style="color:var(--muted);font-size:11px">' + esc(groupName(permission.group)) + '</td><td style="color:var(--faint);font-size:11px">' + esc(permission.desc) + '</td><td><span class="type-tag ' + (permission.type === "active" ? "is-active" : "is-reserved") + '">' + (permission.type === "active" ? "生效" : "预留") + '</span></td><td><span class="bound-count">' + permission.bound + "</span></td></tr>";
    }).join("");
  }

  function renderPermissions() {
    const permissions = filteredPermissions();
    const groupCounts = DATA.groupCounts();
    const indexHtml = ['<button type="button" class="catalog-index-item' + (state.filters.permsModule === "all" ? " is-active" : "") + '" data-filter-perms-module="all"><span>全部权限</span><span class="catalog-index-count">' + PERMISSIONS.length + "</span></button>"]
      .concat(groupCounts.map(function (group) {
        return '<button type="button" class="catalog-index-item' + (state.filters.permsModule === group.id ? " is-active" : "") + '" data-filter-perms-module="' + group.id + '"><span>' + esc(group.name) + '</span><span class="catalog-index-count">' + group.count + "</span></button>";
      }))
      .join("");
    const typeChips = [
      ["all", "全部"],
      ["active", "生效"],
      ["reserved", "预留"]
    ].map(function (pair) {
      return '<button type="button" class="chip-btn' + (state.filters.permsType === pair[0] ? " is-active" : "") + '" data-filter-perms-type="' + pair[0] + '">' + pair[1] + "</button>";
    }).join("");
    return renderPageHead(
      "ACCESS / PERMISSIONS",
      "权限目录",
      "60 个权限码：52 个生效、8 个预留。权限码与接口静态绑定，新增/删除接口已移除。",
      '<span class="role-badge is-system">只读目录</span>'
    )
      + '<div class="catalog-layout"><section class="panel ticks catalog-index-panel"><div class="catalog-index" aria-label="权限模块">' + indexHtml + "</div></section>"
      + '<section class="panel ticks"><div class="catalog-toolbar"><label class="search-field">' + icon("search", 14) + '<input type="search" data-filter="perms-search" value="' + esc(state.filters.permsSearch) + '" placeholder="搜索权限码、名称、说明" aria-label="搜索权限"></label><div class="filter-chips">' + typeChips + '</div><span class="result-count" data-count="perms">' + permissions.length + " / " + PERMISSIONS.length + " 个权限码</span></div>"
      + '<div class="table-wrap"><table class="data-table"><thead><tr><th>权限码</th><th>名称</th><th>模块</th><th>说明</th><th>类型</th><th>绑定接口</th></tr></thead><tbody id="perms-table-body">' + renderPermissionRows(permissions) + "</tbody></table></div>"
      + '<div class="catalog-note">' + icon("lock", 14) + "<span>只读：新增/删除权限接口已移除。预留权限只控制前端可见性，不构成安全边界。</span></div></section></div>";
  }

  function updatePermissionsTable() {
    const permissions = filteredPermissions();
    const body = document.getElementById("perms-table-body");
    if (body) body.innerHTML = renderPermissionRows(permissions);
    const count = document.querySelector('[data-count="perms"]');
    if (count) count.textContent = permissions.length + " / " + PERMISSIONS.length + " 个权限码";
  }

  /* ---------- audit ---------- */

  function renderAuditRows(events) {
    if (!events.length) {
      return '<tr><td colspan="6"><div class="empty-state"><strong>没有匹配的审计事件。</strong>切换筛选条件再试。</div></td></tr>';
    }
    return events.map(function (event, index) {
      return '<tr style="--i:' + Math.min(index, 10) + '"><td class="audit-time">' + esc(event.time) + '</td><td><span class="audit-actor">' + esc(event.actor) + '</span><span class="audit-role">' + esc(roleLabel(event.actorRole)) + '</span></td><td class="audit-main">' + esc(event.action) + '<span class="target"> ' + esc(event.target) + "</span>" + (event.reason ? '<span class="reason">' + esc(event.reason) + "</span>" : "") + '</td><td>' + renderAuditResult(event) + '</td><td class="audit-ip mono" style="color:var(--faint);font-size:10px">' + esc(event.ip) + "</td><td>" + (event.type === "change" ? "权限变更" : event.type === "system" ? "系统" : "访问") + "</td></tr>";
    }).join("");
  }

  function renderAudit() {
    const events = filteredAudit();
    const filterChips = [
      ["all", "全部"],
      ["allow", "允许"],
      ["deny", "拒绝"],
      ["change", "权限变更"]
    ].map(function (pair) {
      return '<button type="button" class="chip-btn' + (state.filters.auditFilter === pair[0] ? " is-active" : "") + '" data-filter-audit="' + pair[0] + '">' + pair[1] + "</button>";
    }).join("");
    return renderPageHead(
      "ACCESS / AUDIT",
      "审计",
      "每一次允许与拒绝都会留下记录。拒绝记录保留缺失的权限码，方便核对边界。",
      '<span class="role-badge is-system">最近 24 小时</span>'
    )
      + '<div class="audit-page-toolbar"><div class="filter-chips" aria-label="筛选审计">' + filterChips + '</div><span class="result-count" data-count="audit">' + events.length + " / " + state.audit.length + " 条记录</span></div>"
      + '<section class="panel ticks"><div class="table-wrap"><table class="data-table audit-table"><thead><tr><th>时间</th><th>身份</th><th>事件</th><th>结果</th><th class="audit-ip">IP</th><th>类型</th></tr></thead><tbody id="audit-table-body">' + renderAuditRows(events) + "</tbody></table></div></section>";
  }

  function updateAuditTable() {
    const events = filteredAudit();
    const body = document.getElementById("audit-table-body");
    if (body) body.innerHTML = renderAuditRows(events);
    const count = document.querySelector('[data-count="audit"]');
    if (count) count.textContent = events.length + " / " + state.audit.length + " 条记录";
  }

  /* ---------- forbidden ---------- */

  function renderForbidden(meta) {
    const ident = identity();
    const role = currentRole();
    const permission = meta.permission || "未知权限";
    const switchButton = state.role !== "admin"
      ? '<button type="button" class="btn btn-primary" data-role-switch="admin">' + icon("shield", 14) + "切换到管理员</button>"
      : "";
    return '<section class="forbidden"><div class="forbidden-code" aria-hidden="true">403</div><div class="forbidden-copy"><p class="forbidden-kicker">ACCESS / DENIED</p><h1 class="forbidden-title">这条路径不在你的边⁠界内。</h1><p class="forbidden-lede">当前身份「' + esc(ident.label) + '」没有进入「' + esc(meta.label) + '」所需的权限。即使直接在地址栏输⁠入，后端也会拒绝。</p><span class="missing-perm">' + icon("lock", 13) + "缺少 " + esc(permission) + '</span><div class="forbidden-actions"><a class="btn btn-ghost" href="#/overview">' + icon("arrow", 13) + "回到访问概览</a>" + switchButton + '</div><p class="forbidden-identity">当前身份：' + esc(ident.name) + " / " + esc(ident.label) + " · " + (role ? role.permissions.length : 0) + " 项有效权限</p></div></section>";
  }

  function renderView(route) {
    switch (route) {
      case "users": return renderUsers();
      case "roles": return renderRoles();
      case "permissions": return renderPermissions();
      case "audit": return renderAudit();
      default: return renderOverview();
    }
  }

  /* ---------- modal ---------- */

  function modalRoleOptions(selected) {
    return state.roles.map(function (role) {
      const isSelected = selected.has(role.id);
      return '<button type="button" class="role-option' + (isSelected ? " is-selected" : "") + '" data-action="toggle-modal-role" data-id="' + esc(role.id) + '" aria-pressed="' + isSelected + '"><span class="role-check">' + icon("check", 9) + '</span><span><span class="role-option-name">' + esc(role.name) + '</span><span class="role-option-meta">' + esc(role.code) + " · " + role.permissions.length + " 权限</span></span></button>";
    }).join("");
  }

  function renderCreateUserModal() {
    const selected = state.modal.data.selected;
    const submitDisabled = selected.size === 0;
    return '<div class="modal-overlay" data-action="close-modal"><div class="modal is-wide" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><p class="modal-kicker">USERS / NEW</p><h2 class="modal-title" id="modal-title">新建用户</h2><p class="modal-sub">角色决定这个账户能看到的菜单与接口。至少选择一个角色。</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">' + icon("close", 15) + '</button></div><form id="create-user-form"><div class="modal-body"><div class="form-grid"><label class="form-field"><span class="form-label">用户名</span><input class="form-input" name="username" placeholder="例如 lin.cheng" autocomplete="off"></label><label class="form-field"><span class="form-label">姓名</span><input class="form-input" name="name" placeholder="例如 林澄" autocomplete="off"></label><label class="form-field is-full"><span class="form-label">邮箱</span><input class="form-input" name="email" type="email" placeholder="name@chenguang.ai" autocomplete="off"></label><label class="form-field is-full"><span class="form-label">初始密码</span><input class="form-input" name="password" type="password" value="123456"></label><div class="form-field is-full"><span class="form-label">角色</span><div class="role-select-grid">' + modalRoleOptions(selected) + '</div><p class="form-hint">未授权用户只能访问工作台与个人中心。至少选择一个角色后才能创建。</p></div></div><p class="form-error-text" id="modal-error" role="alert"></p></div><div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary"' + (submitDisabled ? " disabled" : "") + ">" + icon("plus", 13) + "创建用户</button></div></form></div></div>";
  }

  function renderAssignModal() {
    const user = state.users.find(function (item) { return item.id === state.modal.data.userId; });
    if (!user) return "";
    const selected = state.modal.data.selected;
    const danger = isLastActiveAdmin(user)
      ? '<div class="danger-note">' + icon("warning", 14) + "<span>这是最后一个活跃超级管理员。移除 admin 角色会被后端拒绝。</span></div>"
      : "";
    return '<div class="modal-overlay" data-action="close-modal"><div class="modal is-wide" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><p class="modal-kicker">USERS / ROLES</p><h2 class="modal-title" id="modal-title">分配角色</h2><p class="modal-sub">' + esc(user.name) + " · " + esc(user.email) + "</p></div><button type=\"button\" class=\"modal-close\" data-action=\"close-modal\" aria-label=\"关闭\">" + icon("close", 15) + '</button></div><form id="assign-roles-form"><div class="modal-body">' + danger + '<div class="role-select-grid" style="margin-top:' + (danger ? "14px" : "0") + '">' + modalRoleOptions(selected) + '</div><p class="form-hint" style="margin-top:10px">至少保留一个角色；非超管不能授予 admin 角色，也不能授予超出自身权限的角色。</p><p class="form-error-text" id="modal-error" role="alert"></p></div><div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">' + icon("check", 13) + "保存角色</button></div></form></div></div>";
  }

  function renderCreateRoleModal() {
    return '<div class="modal-overlay" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><p class="modal-kicker">ROLES / NEW</p><h2 class="modal-title" id="modal-title">新建角色</h2><p class="modal-sub">新角色从 0 项权限开始；创建后在权限矩阵中勾选。</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">' + icon("close", 15) + '</button></div><form id="create-role-form"><div class="modal-body"><div class="form-grid"><label class="form-field"><span class="form-label">角色名称</span><input class="form-input" name="name" placeholder="例如 知识库审核员" autocomplete="off"></label><label class="form-field"><span class="form-label">角色编码</span><input class="form-input" name="code" placeholder="例如 kb_reviewer" autocomplete="off"></label><label class="form-field is-full"><span class="form-label">描述</span><textarea class="form-textarea" name="description" placeholder="说明这个角色负责什么，以及不应该做什么。"></textarea></label></div><p class="form-error-text" id="modal-error" role="alert"></p></div><div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">' + icon("plus", 13) + "创建角色</button></div></form></div></div>";
  }

  function renderDeleteUserModal() {
    const user = state.users.find(function (item) { return item.id === state.modal.data.userId; });
    if (!user) return "";
    return '<div class="modal-overlay" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><p class="modal-kicker">USERS / DELETE</p><h2 class="modal-title" id="modal-title">删除用户</h2><p class="modal-sub">' + esc(user.name) + " · " + esc(user.username) + "</p></div><button type=\"button\" class=\"modal-close\" data-action=\"close-modal\" aria-label=\"关闭\">" + icon("close", 15) + '</button></div><form id="delete-user-form"><div class="modal-body"><div class="danger-note">' + icon("warning", 14) + "<span>删除后该账户无法登录，角色关联会被移除。此操作不可撤销。</span></div><p class=\"form-hint\" style=\"margin-top:12px\">确定删除「" + esc(user.name) + "」？</p><p class=\"form-error-text\" id=\"modal-error\" role=\"alert\"></p></div><div class=\"modal-foot\"><button type=\"button\" class=\"btn btn-ghost\" data-action=\"close-modal\">取消</button><button type=\"submit\" class=\"btn btn-danger\" style=\"border-color:rgba(217,119,107,.35)\">删除用户</button></div></form></div></div>";
  }

  function renderDeleteRoleModal() {
    const role = roleById(state.modal.data.roleId);
    if (!role) return "";
    return '<div class="modal-overlay" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><p class="modal-kicker">ROLES / DELETE</p><h2 class="modal-title" id="modal-title">删除角色</h2><p class="modal-sub">' + esc(role.name) + " · " + esc(role.code) + "</p></div><button type=\"button\" class=\"modal-close\" data-action=\"close-modal\" aria-label=\"关闭\">" + icon("close", 15) + '</button></div><form id="delete-role-form"><div class="modal-body"><div class="danger-note">' + icon("warning", 14) + "<span>只有未被用户引用的自定义角色可以删除。此操作不可撤销。</span></div><p class=\"form-hint\" style=\"margin-top:12px\">确定删除「" + esc(role.name) + "」？</p><p class=\"form-error-text\" id=\"modal-error\" role=\"alert\"></p></div><div class=\"modal-foot\"><button type=\"button\" class=\"btn btn-ghost\" data-action=\"close-modal\">取消</button><button type=\"submit\" class=\"btn btn-danger\" style=\"border-color:rgba(217,119,107,.35)\">删除角色</button></div></form></div></div>";
  }

  function renderModal() {
    if (!state.modal) {
      modalRoot.innerHTML = "";
      return;
    }
    let html = "";
    if (state.modal.type === "create-user") html = renderCreateUserModal();
    if (state.modal.type === "assign-roles") html = renderAssignModal();
    if (state.modal.type === "create-role") html = renderCreateRoleModal();
    if (state.modal.type === "delete-user") html = renderDeleteUserModal();
    if (state.modal.type === "delete-role") html = renderDeleteRoleModal();
    modalRoot.innerHTML = html;
    const firstField = modalRoot.querySelector("input, textarea, select") || modalRoot.querySelector(".role-option") || modalRoot.querySelector("button");
    if (firstField) {
      window.requestAnimationFrame(function () { firstField.focus(); });
    }
  }

  function openModal(type, data) {
    state.modalTrigger = document.activeElement;
    state.modal = { type: type, data: data || {} };
    if (type === "create-user") state.modal.data.selected = new Set();
    if (type === "assign-roles") {
      const user = state.users.find(function (item) { return item.id === state.modal.data.userId; });
      state.modal.data.selected = new Set(user ? user.roles : []);
    }
    renderModal();
  }

  function closeModal() {
    if (!state.modal) return;
    state.modal = null;
    renderModal();
    if (state.modalTrigger && document.contains(state.modalTrigger)) {
      state.modalTrigger.focus();
    }
    state.modalTrigger = null;
  }

  function setModalError(message) {
    const el = document.getElementById("modal-error");
    if (el) el.textContent = message;
  }

  /* ---------- toast ---------- */

  function showToast(message, tone, kicker) {
    const el = document.createElement("div");
    el.className = "toast" + (tone ? " is-" + tone : "");
    el.setAttribute("role", "status");
    el.innerHTML = '<span class="toast-kicker">' + esc(kicker || "信号") + "</span>" + esc(message);
    toastRoot.appendChild(el);
    window.setTimeout(function () {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      window.setTimeout(function () { el.remove(); }, 220);
    }, 3400);
  }

  /* ---------- actions ---------- */

  function switchRole(role) {
    if (!IDENTITIES[role] || state.role === role) return;
    state.role = role;
    state.modal = null;
    state.railOpen = false;
    state.draftRoleId = null;
    state.focusAfterRender = true;
    try {
      window.localStorage.setItem("cglx.role", role);
    } catch (error) {
      /* ignore */
    }
    render();
    showToast("已切换到「" + identity().label + "」身份。", role === "admin" ? "allow" : "info", "身份切换");
  }

  function savePermissions() {
    const role = roleById(state.selectedRoleId);
    if (!role) return;
    if (role.id === "admin") {
      showToast("admin 角色权限不可裁剪。", "deny", "已拒绝");
      return;
    }
    const missing = validateDraft(state.draftPermissions);
    if (missing.length) {
      updateMatrixFeedback();
      showToast("先补齐读取依赖，再保存权限。", "deny", "已阻止");
      return;
    }
    role.permissions = Array.from(state.draftPermissions);
    updateMatrixFeedback();
    refreshRoleList();
    showToast("已保存 " + role.permissions.length + " 项权限到「" + role.name + "」。", "allow", "已保存");
  }

  function togglePermission(code) {
    const role = roleById(state.selectedRoleId);
    if (!role || role.id === "admin") return;
    if (state.draftPermissions.has(code)) state.draftPermissions.delete(code);
    else state.draftPermissions.add(code);
    const button = document.querySelector('[data-action="toggle-permission"][data-code="' + code + '"]');
    if (button) button.setAttribute("aria-checked", String(state.draftPermissions.has(code)));
    updateMatrixFeedback();
  }

  function handleCreateUser(form) {
    const data = new FormData(form);
    const username = String(data.get("username") || "").trim();
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const selected = state.modal.data.selected;
    if (!username || !name || !email) {
      setModalError("用户名、姓名、邮箱都不能为空。");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setModalError("请输入有效的邮箱地址。");
      return;
    }
    if (!password) {
      setModalError("请输入初始密码。");
      return;
    }
    if (state.users.some(function (user) { return user.username === username; })) {
      setModalError("用户名已存在。");
      return;
    }
    if (!selected.size) {
      setModalError("至少选择一个角色。未授权用户只能访问工作台与个人中心。");
      return;
    }
    const user = {
      id: "u-" + Date.now(),
      name: name,
      username: username,
      email: email,
      roles: Array.from(selected),
      status: "active",
      lastLogin: "刚刚",
      superuser: false
    };
    state.users.push(user);
    closeModal();
    render();
    showToast("已创建用户「" + user.name + "」，角色：" + user.roles.map(roleLabel).join("、") + "。", "allow", "已创建");
  }

  function handleAssignRoles(form) {
    const user = state.users.find(function (item) { return item.id === state.modal.data.userId; });
    if (!user) {
      closeModal();
      return;
    }
    const selected = state.modal.data.selected;
    if (!selected.size) {
      setModalError("用户至少需要保留一个角色。");
      return;
    }
    const removesAdmin = user.roles.indexOf("admin") !== -1 && !selected.has("admin");
    if (removesAdmin && isLastActiveAdmin(user)) {
      setModalError("系统必须保留至少一个超级管理员，不能移除最后一个 admin 角色。");
      return;
    }
    if (selected.has("admin") && state.role !== "admin") {
      setModalError("仅超级管理员可以授予 admin 角色。");
      return;
    }
    user.roles = Array.from(selected);
    closeModal();
    render();
    showToast("已更新「" + user.name + "」的角色。", "allow", "已保存");
  }

  function handleCreateRole(form) {
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const code = String(data.get("code") || "").trim();
    const description = String(data.get("description") || "").trim();
    if (!name || !code) {
      setModalError("角色名称和编码都不能为空。");
      return;
    }
    if (!/^[a-z][a-z0-9_]*$/.test(code)) {
      setModalError("角色编码只能使用小写字母、数字和下划线，并以字母开头。");
      return;
    }
    if (state.roles.some(function (role) { return role.code === code; })) {
      setModalError("角色编码已存在。");
      return;
    }
    const role = {
      id: code,
      name: name,
      code: code,
      system: false,
      color: "#8f8fd8",
      desc: description || "自定义角色",
      permissions: []
    };
    state.roles.push(role);
    state.selectedRoleId = role.id;
    state.draftRoleId = null;
    closeModal();
    window.location.hash = "#/roles/" + encodeURIComponent(role.id);
    render();
    showToast("已创建角色「" + role.name + "」，现在还只有 0 项权限。", "allow", "已创建");
  }

  function handleDeleteUser(form) {
    const user = state.users.find(function (item) { return item.id === state.modal.data.userId; });
    if (!user) {
      closeModal();
      return;
    }
    if (user.id === identity().userId) {
      setModalError("不能删除当前登录用户。");
      return;
    }
    if (isLastActiveAdmin(user)) {
      setModalError("系统必须保留至少一个超级管理员。");
      return;
    }
    state.users = state.users.filter(function (item) { return item.id !== user.id; });
    closeModal();
    render();
    showToast("已删除用户「" + user.name + "」。", "allow", "已删除");
  }

  function handleDeleteRole(form) {
    const role = roleById(state.modal.data.roleId);
    if (!role) {
      closeModal();
      return;
    }
    if (role.system) {
      setModalError("系统内置角色不可删除。");
      return;
    }
    const count = roleUserCount(role.id);
    if (count > 0) {
      setModalError("该角色已分配给 " + count + " 个用户，请先解除关联。");
      return;
    }
    state.roles = state.roles.filter(function (item) { return item.id !== role.id; });
    state.selectedRoleId = "operator";
    state.draftRoleId = null;
    closeModal();
    window.location.hash = "#/roles/operator";
    render();
    showToast("已删除角色「" + role.name + "」。", "allow", "已删除");
  }

  function copyCode(code) {
    const done = function () { showToast("已复制 " + code + "。", "allow", "已复制"); };
    const fail = function () { showToast("复制失败，请手动选择权限码。", "deny", "复制失败"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(fail);
      return;
    }
    try {
      const input = document.createElement("textarea");
      input.value = code;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
      done();
    } catch (error) {
      fail();
    }
  }

  /* ---------- events ---------- */

  function onDocumentClick(event) {
    const roleSwitch = event.target.closest("[data-role-switch]");
    if (roleSwitch) {
      switchRole(roleSwitch.getAttribute("data-role-switch"));
      return;
    }

    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;

    const action = actionEl.getAttribute("data-action");
    if (action === "close-modal" && actionEl.classList.contains("modal-overlay") && event.target !== actionEl) {
      return;
    }

    if (action === "toggle-rail") {
      state.railOpen = !state.railOpen;
      applyRailState();
      return;
    }
    if (action === "close-rail") {
      state.railOpen = false;
      applyRailState();
      return;
    }
    if (action === "open-create-user") {
      openModal("create-user");
      return;
    }
    if (action === "open-assign") {
      openModal("assign-roles", { userId: actionEl.getAttribute("data-id") });
      return;
    }
    if (action === "delete-user") {
      const user = state.users.find(function (item) { return item.id === actionEl.getAttribute("data-id"); });
      if (!user) return;
      if (user.id === identity().userId) {
        showToast("不能删除当前登录用户。", "deny", "已拒绝");
        return;
      }
      if (isLastActiveAdmin(user)) {
        showToast("系统必须保留至少一个超级管理员。", "deny", "已拒绝");
        return;
      }
      openModal("delete-user", { userId: user.id });
      return;
    }
    if (action === "open-create-role") {
      openModal("create-role");
      return;
    }
    if (action === "delete-role") {
      const role = roleById(actionEl.getAttribute("data-id"));
      if (!role) return;
      if (role.system) {
        showToast("系统内置角色不可删除。", "deny", "已拒绝");
        return;
      }
      const count = roleUserCount(role.id);
      if (count > 0) {
        showToast("该角色已分配给 " + count + " 个用户，请先解除关联。", "deny", "已拒绝");
        return;
      }
      openModal("delete-role", { roleId: role.id });
      return;
    }
    if (action === "toggle-permission") {
      togglePermission(actionEl.getAttribute("data-code"));
      return;
    }
    if (action === "save-permissions") {
      savePermissions();
      return;
    }
    if (action === "reset-permissions") {
      const role = roleById(state.selectedRoleId);
      if (!role) return;
      state.draftPermissions = new Set(role.permissions);
      refreshRoleDetail();
      showToast("已撤销未保存的修改。", "info", "已撤销");
      return;
    }
    if (action === "select-all-permissions") {
      state.draftPermissions = new Set(PERMISSIONS.map(function (permission) { return permission.code; }));
      refreshRoleDetail();
      return;
    }
    if (action === "clear-permissions") {
      state.draftPermissions = new Set();
      refreshRoleDetail();
      return;
    }
    if (action === "toggle-modal-role") {
      const roleId = actionEl.getAttribute("data-id");
      const selected = state.modal.data.selected;
      if (selected.has(roleId)) selected.delete(roleId);
      else selected.add(roleId);
      const isSelected = selected.has(roleId);
      actionEl.classList.toggle("is-selected", isSelected);
      actionEl.setAttribute("aria-pressed", String(isSelected));
      const submit = document.querySelector("#create-user-form button[type='submit'], #assign-roles-form button[type='submit']");
      if (submit) submit.disabled = selected.size === 0;
      return;
    }
    if (action === "copy-code") {
      copyCode(actionEl.getAttribute("data-code"));
      return;
    }
    if (action === "close-modal") {
      closeModal();
      return;
    }
    if (action === "filter-role") {
      state.filters.usersRole = actionEl.getAttribute("data-filter-role");
      document.querySelectorAll("[data-filter-role]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-filter-role") === state.filters.usersRole);
      });
      updateUsersTable();
      return;
    }
    if (action === "filter-status") {
      state.filters.usersStatus = actionEl.getAttribute("data-filter-status");
      document.querySelectorAll("[data-filter-status]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-filter-status") === state.filters.usersStatus);
      });
      updateUsersTable();
      return;
    }
    if (action === "filter-audit") {
      state.filters.auditFilter = actionEl.getAttribute("data-filter-audit");
      document.querySelectorAll("[data-filter-audit]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-filter-audit") === state.filters.auditFilter);
      });
      updateAuditTable();
      return;
    }
    if (action === "filter-perms-type") {
      state.filters.permsType = actionEl.getAttribute("data-filter-perms-type");
      document.querySelectorAll("[data-filter-perms-type]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-filter-perms-type") === state.filters.permsType);
      });
      updatePermissionsTable();
      return;
    }
    if (action === "filter-perms-module") {
      state.filters.permsModule = actionEl.getAttribute("data-filter-perms-module");
      document.querySelectorAll("[data-filter-perms-module]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-filter-perms-module") === state.filters.permsModule);
      });
      updatePermissionsTable();
      return;
    }
  }

  function onDocumentSubmit(event) {
    const form = event.target;
    if (!form || !form.id) return;
    if (form.id === "create-user-form") {
      event.preventDefault();
      handleCreateUser(form);
    } else if (form.id === "assign-roles-form") {
      event.preventDefault();
      handleAssignRoles(form);
    } else if (form.id === "create-role-form") {
      event.preventDefault();
      handleCreateRole(form);
    } else if (form.id === "delete-user-form") {
      event.preventDefault();
      handleDeleteUser(form);
    } else if (form.id === "delete-role-form") {
      event.preventDefault();
      handleDeleteRole(form);
    }
  }

  function onDocumentInput(event) {
    const target = event.target;
    if (!target || !target.getAttribute) return;
    const filter = target.getAttribute("data-filter");
    if (filter === "users-search") {
      state.filters.usersSearch = target.value;
      updateUsersTable();
    } else if (filter === "perms-search") {
      state.filters.permsSearch = target.value;
      updatePermissionsTable();
    }
  }

  function onDocumentChange(event) {
    if (event.target && event.target.id === "mobile-role-select") {
      switchRole(event.target.value);
    }
  }

  function onKeydown(event) {
    if (event.key === "Escape") {
      if (state.modal) {
        closeModal();
        return;
      }
      if (state.railOpen) {
        state.railOpen = false;
        applyRailState();
      }
    }
    if (event.key !== "Tab" || !state.modal) return;
    const modal = document.querySelector(".modal");
    if (!modal) return;
    const focusables = Array.from(modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onHashChange() {
    const parsed = parseHash();
    state.route = parsed.route;
    state.routeParam = parsed.param;
    state.modal = null;
    state.railOpen = false;
    state.draftRoleId = null;
    state.focusAfterRender = true;
    render();
  }

  function boot() {
    state.role = initialRole();
    const parsed = parseHash();
    state.route = parsed.route;
    state.routeParam = parsed.param;
    if (parsed.route === "roles" && parsed.param && roleById(parsed.param)) {
      state.selectedRoleId = parsed.param;
    }
    const typeParam = getQueryParam("type");
    if (typeParam === "active" || typeParam === "reserved") {
      state.filters.permsType = typeParam;
    }
    render();

    const modalParam = getQueryParam("modal");
    if (modalParam === "create" && state.route === "users" && hasPermission("user:create")) {
      openModal("create-user");
    } else if (modalParam === "assign" && state.route === "users" && hasPermission("user:assign_role")) {
      const userId = getQueryParam("user");
      if (userId && state.users.some(function (user) { return user.id === userId; })) {
        openModal("assign-roles", { userId: userId });
      }
    }

    if (getQueryParam("demo") === "dependency" && state.route === "roles") {
      const role = roleById(state.selectedRoleId);
      if (role && role.id !== "admin") {
        state.draftPermissions = new Set(role.permissions);
        state.draftPermissions.delete("agent:read");
        state.draftPermissions.add("agent:create");
        refreshRoleDetail();
      }
    }
  }

  document.addEventListener("click", onDocumentClick);
  document.addEventListener("submit", onDocumentSubmit);
  document.addEventListener("input", onDocumentInput);
  document.addEventListener("change", onDocumentChange);
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("hashchange", onHashChange);
  if (railBackdrop) {
    railBackdrop.addEventListener("click", function () {
      state.railOpen = false;
      applyRailState();
    });
  }

  boot();
})();
