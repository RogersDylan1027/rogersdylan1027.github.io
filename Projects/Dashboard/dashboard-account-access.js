/*
  My Dashboard · Account Approval Runtime · Version 0.11.5
  AI Account Manager · 2026-12-04
*/
(function () {
  "use strict";

  const config = window.DashboardConfig;
  if (!config) return;
  const SUPPORT_PARAM = "support";

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[ch]));
  }

  function formatDate(value) {
    if (!value) return "";
    try { return new Date(value).toLocaleString(); } catch { return String(value); }
  }

  async function getClient() {
    if (window.DashboardEntryAuth?.client) return window.DashboardEntryAuth.client;
    if (!window.supabase?.createClient) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = config.supabaseScriptUrl;
        script.addEventListener("load", resolve, { once: true });
        script.addEventListener("error", reject, { once: true });
        document.head.appendChild(script);
      });
    }
    window.__dashboardAccountClient ||= window.supabase.createClient(
      config.supabaseUrl,
      config.supabasePublishableKey,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
    );
    return window.__dashboardAccountClient;
  }

  function styleButton(button, primary = false, danger = false) {
    button.style.cssText =
      "min-height:36px;padding:8px 13px;border-radius:18px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;" +
      (danger
        ? "border:1px solid #b3261e;background:#fff;color:#b3261e;"
        : primary
          ? "border:1px solid #2450a4;background:#2450a4;color:#fff;"
          : "border:1px solid #b9c0ca;background:#fff;color:#2450a4;");
  }

  async function invokeFunction(client, name, body) {
    const { data, error } = await client.functions.invoke(name, { body });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  }

  function installAccountRequestView() {
    if (!location.pathname.endsWith("/login.html")) return;
    const signUpView = document.getElementById("sign-up-view");
    if (!signUpView || signUpView.dataset.accountRequestInstalled) return;
    signUpView.dataset.accountRequestInstalled = "true";
    signUpView.innerHTML = `
      <h2 class="view-title">Request Access</h2>
      <p class="view-description">
        My Dashboard is invite-only. Enter your email and the Main Admin will review your request.
      </p>
      <form id="dashboard-access-request-form">
        <div class="field">
          <label for="dashboard-access-request-email">Email</label>
          <input id="dashboard-access-request-email" type="email" autocomplete="email" required>
        </div>
        <button class="button primary" type="submit">Request Account</button>
      </form>
      <div class="links">
        <button class="link-button back-to-sign-in" type="button">Back to sign in</button>
      </div>
      <p id="dashboard-access-request-status" class="status" role="status"></p>
    `;

    const form = document.getElementById("dashboard-access-request-form");
    const status = document.getElementById("dashboard-access-request-status");
    form?.addEventListener("submit", async event => {
      event.preventDefault();
      const email = document.getElementById("dashboard-access-request-email")?.value?.trim();
      const button = form.querySelector("button[type=submit]");
      if (!email) return;
      button.disabled = true;
      status.textContent = "Sending your request…";
      status.className = "status";
      try {
        const client = await getClient();
        await invokeFunction(client, "dashboard-account-request", { email });
        status.textContent = "Request sent. You’ll receive an email after the Main Admin reviews it.";
        status.className = "status success";
      } catch (error) {
        console.error("Account request:", error);
        status.textContent = error?.message || "Your request could not be sent.";
        status.className = "status error";
      } finally {
        button.disabled = false;
      }
    });

    signUpView.querySelector(".back-to-sign-in")?.addEventListener("click", () => {
      signUpView.hidden = true;
      const signIn = document.getElementById("sign-in-view");
      if (signIn) signIn.hidden = false;
    });

    const params = new URLSearchParams(location.search);
    if (params.get("approved") === "1") {
      const status = document.getElementById("auth-status");
      if (status) {
        status.textContent = "Your My Dashboard account was approved. You can sign in now.";
        status.classList.add("success");
      }
    }
    const oauthError = params.get("error_description") || params.get("error");
    if (oauthError && /approved|request access|signup/i.test(oauthError)) {
      const status = document.getElementById("auth-status");
      if (status) {
        status.textContent = "That email is not approved for My Dashboard yet. Choose Create account to request access.";
        status.classList.add("error");
      }
    }
  }

  async function installSupportView() {
    if (!location.pathname.endsWith("/login.html")) return;
    const token = new URLSearchParams(location.search).get(SUPPORT_PARAM);
    if (!token) return;

    const card = document.querySelector(".login-card");
    if (!card || card.dataset.supportInstalled) return;
    card.dataset.supportInstalled = "true";
    card.innerHTML = `
      <div id="dashboard-support-view">
        <h2 class="view-title">Account Request Support</h2>
        <p class="view-description">
          This private conversation is only with the admin who reviewed your request.
          It closes 24 hours after the most recent message.
        </p>
        <div id="dashboard-support-messages" style="display:grid;gap:10px;max-height:48vh;overflow:auto;margin:18px 0;"></div>
        <form id="dashboard-support-form">
          <div class="field">
            <label for="dashboard-support-message">Message</label>
            <textarea id="dashboard-support-message" required maxlength="4000"
              style="min-height:100px;width:100%;padding:10px 12px;border:1px solid #d5d9df;border-radius:12px;font:inherit;resize:vertical;"></textarea>
          </div>
          <button class="button primary" type="submit">Send Message</button>
        </form>
        <p id="dashboard-support-status" class="status" role="status"></p>
      </div>
    `;

    const client = await getClient();
    const messages = document.getElementById("dashboard-support-messages");
    const status = document.getElementById("dashboard-support-status");
    const form = document.getElementById("dashboard-support-form");

    async function refresh() {
      const { data, error } = await client.rpc("dashboard_support_get_thread", { requested_token: token });
      if (error) throw error;
      if (!data?.ok) {
        messages.innerHTML = "";
        form.hidden = true;
        status.textContent = "This support link has expired. Submit a new account request if you still need access.";
        status.className = "status error";
        return;
      }
      const rows = Array.isArray(data.messages) ? data.messages : [];
      messages.innerHTML = rows.length ? rows.map(message => `
        <div style="padding:10px 12px;border-radius:12px;background:${message.sender_kind === "admin" ? "#e8f0fe" : "#f2f3f5"};">
          <div style="font-size:11px;font-weight:800;margin-bottom:4px;">${message.sender_kind === "admin" ? "Admin" : "You"}</div>
          <div style="white-space:pre-wrap;line-height:1.45;">${esc(message.message)}</div>
          <div style="font-size:10px;color:#777;margin-top:5px;">${esc(formatDate(message.created_at))}</div>
        </div>`).join("") : '<p style="color:#68707c;font-size:13px;">No messages yet. Send a message below if you need help.</p>';
      messages.scrollTop = messages.scrollHeight;
      status.textContent = `Support access remains active until ${formatDate(data.expires_at)} unless another message extends it.`;
      status.className = "status";
    }

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const input = document.getElementById("dashboard-support-message");
      const text = input.value.trim();
      if (!text) return;
      const button = form.querySelector("button");
      button.disabled = true;
      status.textContent = "Sending…";
      try {
        const { data, error } = await client.rpc("dashboard_support_send_message", {
          requested_token: token,
          requested_message: text
        });
        if (error) throw error;
        if (!data?.ok) throw new Error("This support link has expired.");
        input.value = "";
        await refresh();
      } catch (error) {
        status.textContent = error?.message || "Your message could not be sent.";
        status.className = "status error";
      } finally {
        button.disabled = false;
      }
    });

    try { await refresh(); }
    catch (error) {
      status.textContent = error?.message || "Support could not be loaded.";
      status.className = "status error";
    }
  }

  function makeSection(title, description) {
    const section = document.createElement("section");
    section.className = "settings-section";
    section.style.cssText = "margin-top:24px;padding-top:20px;border-top:1px solid #e3e5e8;";
    const h = document.createElement("h3"); h.textContent = title;
    const p = document.createElement("p"); p.className = "settings-section-description"; p.textContent = description;
    section.append(h,p);
    return section;
  }

  async function installAdminAccessControls() {
    if (!location.pathname.endsWith("/index.html") && !location.pathname.endsWith("/Dashboard/")) return false;
    const settings = document.getElementById("settings-view");
    const host = settings?.querySelector(".settings-content");
    if (!host) return false;
    if (document.getElementById("dashboard-account-admin-section")) return true;

    const client = await getClient();
    const { data: access, error } = await client.rpc("dashboard_account_access_state");
    if (error || !access?.admin) return false;

    const section = makeSection(
      "Account Approvals & Roles",
      "Review account requests, assign Regular or Admin roles, and manage Main Admin support conversations."
    );
    section.id = "dashboard-account-admin-section";
    const content = document.createElement("div");
    section.appendChild(content);
    host.appendChild(section);

    async function renderSupport() {
      const { data, error } = await client.rpc("admin_list_assigned_support_threads");
      if (error) throw error;
      const active = (data || []).filter(thread => thread.active);
      const wrapper = document.createElement("div");
      wrapper.innerHTML = `<h4 style="margin:18px 0 8px;">Assigned Support</h4>`;
      if (!active.length) {
        wrapper.insertAdjacentHTML("beforeend", '<p style="font-size:13px;color:#68707c;">No active support conversations.</p>');
        return wrapper;
      }
      active.forEach(thread => {
        const box = document.createElement("div");
        box.style.cssText = "margin:10px 0;padding:12px;border:1px solid #dfe3e8;border-radius:12px;background:#f7f8fa;";
        box.innerHTML = `<strong>${esc(thread.applicant_email)}</strong>
          <div style="font-size:11px;color:#68707c;margin:3px 0 8px;">Active until ${esc(formatDate(thread.expires_at))}</div>
          <div style="display:grid;gap:6px;margin-bottom:8px;">${
            (thread.messages || []).map(m => `<div style="font-size:12px;"><b>${m.sender_kind === "admin" ? "You" : "Applicant"}:</b> ${esc(m.message)}</div>`).join("") ||
            '<span style="font-size:12px;color:#68707c;">No messages yet.</span>'
          }</div>`;
        const form = document.createElement("form");
        form.style.cssText = "display:flex;gap:8px;";
        const input = document.createElement("input");
        input.placeholder = "Reply…"; input.required = true; input.maxLength = 4000;
        input.style.cssText = "flex:1;min-width:0;padding:8px 10px;border:1px solid #c8cdd5;border-radius:10px;";
        const send = document.createElement("button"); send.type="submit"; send.textContent="Send"; styleButton(send, true);
        form.append(input,send);
        form.addEventListener("submit", async e => {
          e.preventDefault(); send.disabled=true;
          try {
            const { data, error } = await client.rpc("admin_send_support_message", {
              requested_thread_id: thread.thread_id,
              requested_message: input.value.trim()
            });
            if (error) throw error;
            if (!data?.ok) throw new Error("This support conversation has expired.");
            await renderAll();
          } catch (err) { alert(err?.message || "Reply could not be sent."); }
          finally { send.disabled=false; }
        });
        box.appendChild(form); wrapper.appendChild(box);
      });
      return wrapper;
    }

    async function renderAll() {
      content.innerHTML = "";
      if (access.main_admin) {
        const requestHeader = document.createElement("h4");
        requestHeader.style.margin = "10px 0 8px";
        requestHeader.textContent = "Account Requests";
        content.appendChild(requestHeader);

        const { data: requests, error: requestError } = await client.rpc("main_admin_list_account_requests");
        if (requestError) throw requestError;
        const pending = (requests || []).filter(item => item.status === "pending");
        if (!pending.length) {
          content.insertAdjacentHTML("beforeend", '<p style="font-size:13px;color:#68707c;">No pending account requests.</p>');
        }
        pending.forEach(request => {
          const row = document.createElement("div");
          row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #eee;";
          row.innerHTML = `<div><strong>${esc(request.email)}</strong><div style="font-size:11px;color:#68707c;">Requested ${esc(formatDate(request.requested_at))}</div></div>`;
          const actions = document.createElement("div");
          actions.style.cssText = "display:flex;gap:7px;";
          const approve = document.createElement("button"); approve.textContent="Approve"; styleButton(approve, true);
          const decline = document.createElement("button"); decline.textContent="Decline"; styleButton(decline, false, true);
          approve.addEventListener("click", () => review(request, "approved", null, approve, decline));
          decline.addEventListener("click", () => {
            const reason = window.prompt("Reason for declining (optional):", "");
            if (reason === null) return;
            review(request, "declined", reason, approve, decline);
          });
          actions.append(approve,decline); row.appendChild(actions); content.appendChild(row);
        });

        const userHeader = document.createElement("h4"); userHeader.style.margin="22px 0 8px"; userHeader.textContent="Account Roles";
        content.appendChild(userHeader);
        const roleNote = document.createElement("p");
        roleNote.style.cssText="margin:0 0 8px;color:#68707c;font-size:12px;line-height:1.45;";
        roleNote.textContent="Regular and Admin currently have the same permissions. Main Admin retains all privileged Dashboard controls.";
        content.appendChild(roleNote);
        const { data: users, error: userError } = await client.rpc("main_admin_list_dashboard_users");
        if (userError) throw userError;
        (users || []).forEach(user => {
          const row = document.createElement("div");
          row.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #eee;";
          const label=document.createElement("span"); label.textContent=user.email;
          if (user.role === "main_admin") {
            const badge=document.createElement("strong"); badge.textContent="Main Admin"; row.append(label,badge);
          } else if (user.role === "ai_helper") {
            const badge=document.createElement("span"); badge.textContent="AI Helper · AI Account Manager";
            badge.style.cssText="font-size:12px;font-weight:700;color:#53657b;";
            row.append(label,badge);
          } else {
            const select=document.createElement("select");
            select.innerHTML='<option value="user">Regular</option><option value="admin">Admin</option>';
            select.value=user.role === "admin" ? "admin" : "user";
            select.addEventListener("change", async () => {
              select.disabled=true;
              try {
                const { error } = await client.rpc("main_admin_set_user_role", {
                  requested_user_id:user.user_id, requested_role:select.value
                });
                if (error) throw error;
              } catch(err) { alert(err?.message || "Role could not be changed."); }
              finally { select.disabled=false; }
            });
            row.append(label,select);
          }
          content.appendChild(row);
        });
        content.appendChild(await renderAiAccountManager());
      }
      content.appendChild(await renderSupport());
    }

    // AI Account Manager (Main Admin only; every call is checked again in Supabase).
    async function renderAiAccountManager() {
      const wrapper = document.createElement("div");
      wrapper.id = "dashboard-ai-account-manager";
      wrapper.innerHTML = `<h4 style="margin:22px 0 4px;">AI Account Manager</h4>
        <p style="margin:0 0 8px;color:#68707c;font-size:12px;line-height:1.45;">Each AI Helper has its own account, starts with no permissions, and can be revoked at once. Every change and every action it takes is recorded below.</p>`;
      const { data: overview, error } = await client.rpc("main_admin_ai_overview");
      if (error) {
        wrapper.insertAdjacentHTML("beforeend", '<p style="font-size:13px;color:#68707c;">The AI Account Manager is not available yet.</p>');
        return wrapper;
      }
      const permissions = overview?.permissions || [];
      const helpers = overview?.helpers || [];
      const candidates = overview?.candidates || [];
      const names = {};
      helpers.forEach(h => { names[h.user_id] = h.display_name; });

      async function act(button, rpc, args) {
        button.disabled = true;
        try {
          const { error: actError } = await client.rpc(rpc, args);
          if (actError) throw actError;
          await renderAll();
        } catch (err) {
          alert(err?.message || "The change could not be saved.");
          button.disabled = false;
        }
      }

      if (!helpers.length) wrapper.insertAdjacentHTML("beforeend", '<p style="font-size:13px;color:#68707c;">No AI Helpers yet.</p>');
      helpers.forEach(helper => {
        const box = document.createElement("div");
        box.style.cssText = "margin:10px 0;padding:12px;border:1px solid #dfe3e8;border-radius:12px;background:#f7f8fa;";
        const revoked = helper.status === "revoked";
        const warnings = [];
        if (!helper.account_approved) warnings.push("account request not approved, so it cannot sign in");
        if (!helper.role_ok) warnings.push("role is not AI Helper");
        if (helper.banned) warnings.push("banned in Supabase Auth");
        box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div><strong>${esc(helper.display_name)}</strong>
              <div style="font-size:12px;color:#68707c;">${esc(helper.email)} · ${esc(helper.agent_key)}</div>
              <div style="font-size:11px;color:#68707c;margin-top:2px;">Last sign-in: ${helper.last_sign_in_at ? esc(formatDate(helper.last_sign_in_at)) : "never"}${
                (helper.groups || []).length ? " · Groups: " + esc(helper.groups.join(", ")) : ""}</div>
              ${warnings.length ? `<div style="font-size:11px;color:#8a5a00;margin-top:2px;">${esc(warnings.join("; "))}</div>` : ""}
            </div>
            <strong style="font-size:12px;color:${revoked ? "#b3261e" : "#1f7a3d"};">${revoked ? "Revoked" : "Active"}</strong>
          </div>`;
        const grantList = document.createElement("div");
        grantList.style.cssText = "display:grid;gap:6px;margin:10px 0;";
        permissions.forEach(perm => {
          const grant = (helper.grants || []).find(g => g.permission === perm.permission);
          const line = document.createElement("label");
          line.style.cssText = "display:flex;gap:8px;align-items:flex-start;font-size:12px;";
          const box2 = document.createElement("input");
          box2.type = "checkbox"; box2.checked = !!grant;
          box2.addEventListener("change", () => act(box2, "main_admin_ai_set_grant", {
            p_user_id: helper.user_id, p_permission: perm.permission, p_enabled: box2.checked
          }));
          const text = document.createElement("span");
          text.innerHTML = `<b>${esc(perm.permission)}</b> · ${esc(perm.description)}${
            grant?.expires_at ? ` <i>(until ${esc(formatDate(grant.expires_at))})</i>` : ""}`;
          line.append(box2, text); grantList.appendChild(line);
        });
        box.appendChild(grantList);
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.textContent = revoked ? "Restore access" : "Revoke access";
        styleButton(toggle, revoked, !revoked);
        toggle.addEventListener("click", () => {
          if (revoked) { act(toggle, "main_admin_ai_set_status", { p_user_id: helper.user_id, p_status: "active" }); return; }
          const reason = window.prompt(`Revoke ${helper.display_name}? It is locked out of My Dashboard at once. Reason (optional):`, "");
          if (reason === null) return;
          act(toggle, "main_admin_ai_set_status", { p_user_id: helper.user_id, p_status: "revoked", p_reason: reason });
        });
        box.appendChild(toggle);
        wrapper.appendChild(box);
      });

      if (candidates.length) {
        const form = document.createElement("form");
        form.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0;";
        const pick = document.createElement("select");
        pick.innerHTML = candidates.map(c => `<option value="${esc(c.user_id)}">${esc(c.email)}</option>`).join("");
        const name = document.createElement("input");
        name.placeholder = "Display name"; name.required = true; name.maxLength = 80;
        name.style.cssText = "flex:1;min-width:140px;padding:8px 10px;border:1px solid #c8cdd5;border-radius:10px;";
        const add = document.createElement("button"); add.type = "submit"; add.textContent = "Register AI Helper"; styleButton(add, true);
        form.append(pick, name, add);
        form.addEventListener("submit", e => {
          e.preventDefault();
          const email = candidates.find(c => c.user_id === pick.value)?.email || "";
          act(add, "main_admin_ai_register", {
            p_user_id: pick.value, p_agent_key: email.split("@")[0], p_display_name: name.value.trim()
          });
        });
        wrapper.insertAdjacentHTML("beforeend", '<div style="font-size:12px;font-weight:700;margin-top:12px;">Register an AI Helper account (starts with no permissions)</div>');
        wrapper.appendChild(form);
      }

      const { data: log, error: logError } = await client.rpc("main_admin_ai_activity", { p_limit: 50 });
      const history = document.createElement("details");
      history.style.cssText = "margin:10px 0;font-size:12px;";
      history.innerHTML = "<summary style=\"cursor:pointer;font-weight:700;\">Activity history</summary>";
      const list = document.createElement("div");
      list.style.cssText = "display:grid;gap:4px;margin-top:8px;";
      if (logError) list.textContent = "Activity history could not be loaded.";
      else if (!(log || []).length) list.textContent = "No activity yet.";
      else (log || []).forEach(entry => {
        const item = document.createElement("div");
        const detail = entry.detail && Object.keys(entry.detail).length ? " · " + JSON.stringify(entry.detail) : "";
        item.textContent = `${formatDate(entry.at)} · ${names[entry.subject_id] || "AI Helper"} · ${entry.action} · by ${entry.actor_email || "system"}${detail}`;
        list.appendChild(item);
      });
      history.appendChild(list);
      wrapper.appendChild(history);
      return wrapper;
    }

    async function review(request, decision, reason, ...buttons) {
      buttons.forEach(b => b.disabled=true);
      try {
        await invokeFunction(client, "dashboard-account-review", {
          requestId: request.request_id, decision, reason
        });
        await renderAll();
      } catch (error) {
        alert(error?.message || "The account request could not be reviewed.");
        buttons.forEach(b => b.disabled=false);
      }
    }

    try { await renderAll(); }
    catch (error) {
      content.textContent = error?.message || "Account administration could not be loaded.";
    }
    return true;
  }

  async function installNotificationCenter() {
    const existingRoot = document.getElementById("dashboard-notification-center");
    if (existingRoot?.dataset.dashboardNotificationHydrated === "true") return true;
    if (!window.DashboardEntryAuth?.user || !window.DashboardEntryAuth?.access) return false;
    const access = window.DashboardEntryAuth.access;
    if (!access?.admin) return false;

    const client = await getClient();
    const bar = document.querySelector(".account-bar");
    const root = existingRoot || document.createElement("div");
    root.id = "dashboard-notification-center";
    root.hidden = false;
    root.dataset.dashboardNotificationPersistent = "true";
    root.style.cssText = bar
      ? "position:relative;display:inline-flex;align-items:center;"
      : "position:fixed;z-index:10030;top:calc(12px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));display:inline-flex;align-items:center;";

    const button = root.querySelector("#dashboard-notification-button") || document.createElement("button");
    button.id = "dashboard-notification-button";
    button.type = "button";
    button.setAttribute("aria-label", "Notifications");
    button.setAttribute("aria-expanded", "false");
    button.style.cssText = "position:relative;min-width:38px;height:34px;padding:5px 10px;border:1px solid #b9c0ca;border-radius:18px;background:#fff;color:#252525;font-size:18px;line-height:1;cursor:pointer;";
    if (!button.textContent.trim()) button.textContent = "🔔";

    const badge = root.querySelector("#dashboard-notification-badge") || document.createElement("span");
    badge.id = "dashboard-notification-badge";
    badge.hidden = true;
    badge.style.cssText = "position:absolute;top:-5px;right:-4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#b3261e;color:#fff;font-size:10px;font-weight:800;line-height:18px;text-align:center;";
    if (!badge.parentElement) button.appendChild(badge);

    const panel = root.querySelector("#dashboard-notification-panel") || document.createElement("div");
    panel.id = "dashboard-notification-panel";
    panel.hidden = true;
    panel.style.cssText = "position:absolute;z-index:10020;top:42px;right:0;width:min(360px,calc(100vw - 32px));max-height:70vh;overflow:auto;padding:12px;border:1px solid #d5d9df;border-radius:16px;background:#fff;box-shadow:0 18px 45px rgba(0,0,0,.16);";

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;";
    const heading = document.createElement("strong");
    heading.textContent = "Notifications";
    const markAll = document.createElement("button");
    markAll.type = "button";
    markAll.textContent = "Mark all read";
    markAll.style.cssText = "padding:5px 9px;border:0;background:transparent;color:#2450a4;font:inherit;font-size:11px;font-weight:700;cursor:pointer;";
    header.append(heading, markAll);

    const list = document.createElement("div");
    list.id = "dashboard-notification-list";
    panel.append(header, list);
    if (!button.parentElement) root.appendChild(button);
    if (!panel.parentElement) root.appendChild(panel);
    if (!root.parentElement) {
      if (bar) bar.insertBefore(root, bar.firstChild);
      else document.body.appendChild(root);
    }
    root.dataset.dashboardNotificationHydrated = "true";

    async function openAccountRequests(requestId = null) {
      const settings = document.getElementById("settings-view");
      if (settings) settings.hidden = false;
      await installAdminAccessControls().catch(console.warn);
      setTimeout(() => {
        const section = document.getElementById("dashboard-account-admin-section");
        section?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
      if (requestId) {
        const nextUrl = new URL(location.href);
        nextUrl.searchParams.set("accountRequest", requestId);
        history.replaceState({}, "", nextUrl);
      }
    }

    async function markRead(id) {
      const { error } = await client.from("dashboard_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    }

    async function refresh() {
      const { data, error } = await client.from("dashboard_notifications")
        .select("id,notification_type,title,body,request_id,read_at,created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;

      const rows = data || [];
      const unread = rows.filter(row => !row.read_at).length;
      badge.hidden = unread === 0;
      badge.textContent = unread > 99 ? "99+" : String(unread);
      button.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");

      if (!rows.length) {
        list.innerHTML = '<p style="margin:12px 4px;color:#68707c;font-size:13px;">No notifications yet.</p>';
        return;
      }

      list.innerHTML = "";
      rows.forEach(row => {
        const item = document.createElement("button");
        item.type = "button";
        item.style.cssText =
          "display:block;width:100%;padding:11px 10px;border:0;border-top:1px solid #edf0f3;background:" +
          (row.read_at ? "#fff" : "#f3f7ff") +
          ";color:#252525;text-align:left;font:inherit;cursor:pointer;";
        item.innerHTML =
          '<div style="font-size:13px;font-weight:800;">' + esc(row.title) + '</div>' +
          '<div style="margin-top:3px;font-size:12px;line-height:1.4;color:#59616d;">' + esc(row.body) + '</div>' +
          '<div style="margin-top:5px;font-size:10px;color:#8a919d;">' + esc(formatDate(row.created_at)) + '</div>';
        item.addEventListener("click", async () => {
          try {
            if (!row.read_at) await markRead(row.id);
            panel.hidden = true;
            button.setAttribute("aria-expanded", "false");
            await refresh();
            if (row.notification_type === "account_request" || row.request_id) {
              await openAccountRequests(row.request_id);
            }
          } catch (error) {
            console.warn("Dashboard notification:", error);
          }
        });
        list.appendChild(item);
      });
    }

    button.addEventListener("click", async event => {
      event.stopPropagation();
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
      if (!panel.hidden) await refresh().catch(console.warn);
    });
    panel.addEventListener("click", event => event.stopPropagation());
    document.addEventListener("click", () => {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
    });
    markAll.addEventListener("click", async () => {
      const { error } = await client.from("dashboard_notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
      if (error) console.warn("Mark notifications read:", error);
      await refresh().catch(console.warn);
    });

    await refresh();

    try {
      const userId = window.DashboardEntryAuth.user.id;
      const channel = client.channel("dashboard-notifications-" + userId)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "dashboard_notifications",
          filter: "user_id=eq." + userId
        }, () => refresh().catch(console.warn))
        .subscribe();
      window.addEventListener("pagehide", () => client.removeChannel(channel), { once: true });
    } catch (error) {
      console.warn("Notification realtime subscription:", error);
    }

    setInterval(() => refresh().catch(() => {}), 30000);

    const params = new URLSearchParams(location.search);
    if (params.get("accountRequests") === "1" || params.get("accountRequest")) {
      await openAccountRequests(params.get("accountRequest"));
    }
    return true;
  }

  async function showUnreadNotifications() {
    if (!window.DashboardEntryAuth?.user) return;
    const client = await getClient();
    const { data } = await client.from("dashboard_notifications")
      .select("id,title,body,created_at")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(10);
    if (!data?.length) return;
    const latest = data[0];
    const seenKey = "dashboard-notification-" + latest.id;
    if (window.Notification?.permission === "granted" && !sessionStorage.getItem(seenKey)) {
      try {
        const registration = await navigator.serviceWorker?.ready;
        await registration?.showNotification(latest.title, {
          body: latest.body, icon: config.logoUrl, badge: config.logoUrl,
          tag: "dashboard-admin-" + latest.id,
          data: { url: config.dashboardUrl + "?accountRequests=1" }
        });
        sessionStorage.setItem(seenKey, "1");
      } catch {}
    }
  }

  function ensureNotificationCenter(attempt = 0) {
    const root = document.getElementById("dashboard-notification-center");
    if (root?.dataset.dashboardNotificationHydrated === "true") return;
    installNotificationCenter()
      .then(installed => {
        if (installed === false && attempt < 60) {
          setTimeout(() => ensureNotificationCenter(attempt + 1), 250);
        }
      })
      .catch(error => {
        console.warn("Notification center:", error);
        if (attempt < 60) setTimeout(() => ensureNotificationCenter(attempt + 1), 250);
      });
  }

  function ensureAdminAccessControls(attempt = 0) {
    if (document.getElementById("dashboard-account-admin-section")) return;
    installAdminAccessControls()
      .then(installed => {
        if (installed === false && attempt < 60) {
          setTimeout(() => ensureAdminAccessControls(attempt + 1), 250);
        }
      })
      .catch(error => {
        console.warn("Account administration:", error);
        if (attempt < 60) setTimeout(() => ensureAdminAccessControls(attempt + 1), 250);
      });
  }

  async function init() {
    installAccountRequestView();
    await installSupportView();
    ensureAdminAccessControls();
    ensureNotificationCenter();
    window.addEventListener("dashboard-auth-ready", () => {
      ensureAdminAccessControls();
      ensureNotificationCenter();
    }, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => { init().catch(console.error); },
      { once: true }
    );
  } else {
    init().catch(console.error);
  }
})();
