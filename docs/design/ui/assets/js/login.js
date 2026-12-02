/* ============================================================
   Login — static prototype interactions
   ============================================================ */

(function () {
  "use strict";

  const field = document.getElementById("permission-field");
  const captchaCode = document.getElementById("captcha-code");
  const captchaRefresh = document.getElementById("captcha-refresh");
  const form = document.getElementById("login-form");
  const errorEl = document.getElementById("login-error");
  const usernameEl = document.getElementById("username");
  const passwordEl = document.getElementById("password");
  const captchaEl = document.getElementById("captcha");

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const roles = ["admin", "operator", "viewer", "none"];

  function makeCode() {
    let code = "";
    for (let i = 0; i < 4; i += 1) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function refreshCaptcha() {
    captchaCode.textContent = makeCode();
    captchaRefresh.classList.remove("is-refreshing");
    // force restart of the small refresh animation
    void captchaRefresh.offsetWidth;
    captchaRefresh.classList.add("is-refreshing");
    window.setTimeout(() => captchaRefresh.classList.remove("is-refreshing"), 320);
  }

  function setRole(role) {
    try {
      window.localStorage.setItem("cglx.role", role);
    } catch (error) {
      /* file:// contexts may block storage; the query parameter still carries the role */
    }
  }

  function enter(role) {
    setRole(role);
    document.body.classList.add("is-entering");
    window.setTimeout(() => {
      window.location.href = "app.html?role=" + encodeURIComponent(role) + "#/overview";
    }, 180);
  }

  function roleFromUsername(value) {
    const name = String(value || "").trim().toLowerCase();
    if (name.includes("operator") || name.includes("运营")) return "operator";
    if (name.includes("viewer") || name.includes("访客")) return "viewer";
    if (name.includes("none") || name.includes("无角色")) return "none";
    return "admin";
  }

  function showError(message) {
    errorEl.textContent = message;
    const firstInvalid = form.querySelector("input:invalid, input[aria-invalid='true']");
    if (firstInvalid) firstInvalid.focus();
  }

  function buildPermissionField() {
    if (!field) return;
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 60; i += 1) {
      const cell = document.createElement("span");
      cell.style.setProperty("--i", String(i));
      if (i >= 52) cell.classList.add("is-reserved");
      cell.title = i < 52 ? "active permission" : "reserved permission";
      fragment.appendChild(cell);
    }
    field.appendChild(fragment);
  }

  buildPermissionField();
  refreshCaptcha();

  captchaRefresh.addEventListener("click", refreshCaptcha);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    errorEl.textContent = "";

    [usernameEl, passwordEl, captchaEl].forEach((input) => input.removeAttribute("aria-invalid"));

    if (!usernameEl.value.trim()) {
      usernameEl.setAttribute("aria-invalid", "true");
      showError("请输入用户名。");
      return;
    }
    if (!passwordEl.value) {
      passwordEl.setAttribute("aria-invalid", "true");
      showError("请输入密码。");
      return;
    }
    if (!captchaEl.value.trim()) {
      captchaEl.setAttribute("aria-invalid", "true");
      showError("请输入验证码。");
      return;
    }
    if (captchaEl.value.trim().length !== 4) {
      captchaEl.setAttribute("aria-invalid", "true");
      showError("验证码是 4 位字符。");
      return;
    }

    enter(roleFromUsername(usernameEl.value));
  });

  document.querySelectorAll("[data-role]").forEach((button) => {
    button.addEventListener("click", () => {
      const role = button.getAttribute("data-role");
      if (!roles.includes(role)) return;
      button.classList.add("is-pressed");
      enter(role);
    });
  });

  // The prototype accepts any 4-character captcha; the visible code is a visual cue.
  captchaEl.addEventListener("input", () => {
    captchaEl.value = captchaEl.value.toUpperCase().slice(0, 4);
    captchaEl.removeAttribute("aria-invalid");
    if (errorEl.textContent) errorEl.textContent = "";
  });
})();
