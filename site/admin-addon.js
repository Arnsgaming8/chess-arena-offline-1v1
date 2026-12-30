/*!
 * Chess Arena — Admin panel add-on (site side)
 * Drop-in script for the Chess Arena Cloudflare Worker static site.
 *
 * Adds on top of the existing site code:
 *   - Role badges saved by the admin panel (in Neon)
 *   - A dismissible site notice banner
 *   - Account bans by username, email or player ID
 *   - Shows the "Admin" tab only to accounts whose account email is one of the
 *     fixed admin emails (stored in Neon, checked through the Chess Arena API
 *     Worker with the account's session) and sends it to /admin/
 *
 * It reads bans, badges and the notice from GET /api/moderation on every page
 * load and refreshes them every 60 seconds. No static data file is loaded.
 */
(() => {
  "use strict";
  if (window.__chessArenaAdminAddon) return;
  window.__chessArenaAdminAddon = true;

  const REFRESH_MS = 60000;
  const NOTICE_KEY = "caNoticeDismissed";
  const GLOBAL_ROLES = ["Verified", "Owner", "CEO", "COO", "CIO", "CTO", "Co-CEO", "Co-COO", "Lead Dev", "Admin"];

  const $ = (s, root = document) => root.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const readJSON = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } };
  const normName = v => String(v || "").trim().toLowerCase();
  const normEmail = v => String(v || "").trim().toLowerCase();
  const bridge = () => window.ChessArena;

  /* Admin accounts live in the site database (Neon), reached through the API Worker.
     Only the account session token is sent; the Worker finds the email on the account.
     The admin emails are fixed, so there is no way to add or remove admins. */
  const DEFAULT_API = "https://chess-arena-api.arnavjug-04f.workers.dev";
  const API_BASE = window.CA_API_BASE || DEFAULT_API;
  const SESSION_KEY = "ca_account_session";
  let adminInfo = { key: "", token: "", admin: false, at: 0 };
  function sessionToken() {
    const current = localStorage.getItem("ca_current_user") || "";
    const s = readJSON(SESSION_KEY, null);
    return current && s && s.token && s.key === current ? s.token : "";
  }
  async function checkAdmin(force = false) {
    const key = localStorage.getItem("ca_current_user") || "";
    const token = sessionToken();
    if (!token) { adminInfo = { key, token: "", admin: false, at: Date.now() }; return adminInfo; }
    if (!force && adminInfo.key === key && adminInfo.token === token && Date.now() - adminInfo.at < 60000) return adminInfo;
    try {
      const res = await fetch(`${API_BASE}/api/admin/check`, { cache: "no-store", headers: { Authorization: "Bearer " + token } });
      if (!res.ok) throw new Error("bad status");
      const data = await res.json();
      adminInfo = { key, token, admin: !!data.admin, email: data.email || "", at: Date.now() };
    } catch (e) {
      adminInfo = { key, token, admin: false, email: "", at: 0, error: true };
    }
    return adminInfo;
  }

  const hashCache = new Map();
  async function sha256(text) {
    if (hashCache.has(text)) return hashCache.get(text);
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
    hashCache.set(text, hex);
    return hex;
  }
  function currentProfile() {
    const key = localStorage.getItem("ca_current_user") || "";
    const profiles = readJSON("chessArenaProfilesV2", {});
    const p = key && profiles[key];
    return p ? { key, ...p } : null;
  }
  function fmtDate(ms) {
    try { return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); }
    catch { return new Date(ms).toLocaleDateString(); }
  }

  /* ---------- styles (follow the site's shared visual system) ---------- */
  const style = document.createElement("style");
  style.id = "caAdminAddonStyle";
  style.textContent = `
.ca-notice{max-width:1120px;margin:14px auto 0;padding:0 18px}
.ca-notice-box{display:flex;gap:12px;align-items:flex-start;background:var(--card);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:16px;padding:12px 16px;box-shadow:0 8px 30px #0004}
.ca-notice-box .ca-notice-icon{font-size:1.25rem;line-height:1.3}
.ca-notice-box p{margin:0;flex:1;line-height:1.5}
.ca-notice-box button{background:none;border:0;color:var(--muted);font-size:1.2rem;line-height:1;padding:2px 6px;border-radius:8px}
.ca-notice-box button:hover{background:var(--bg2);color:var(--text)}
.ca-ban-icon{font-size:2.6rem;line-height:1}
.ca-ban-reason{background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:10px 12px;line-height:1.5}
.ca-ban-reason b{display:block;color:var(--muted);font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;margin-bottom:3px}
.ca-ban-meta{display:flex;flex-direction:column;gap:3px}
@media(max-width:600px){.ca-notice{padding:0 12px}}
`;
  document.head.appendChild(style);

  /* ---------- live moderation data (saved in Neon through the API Worker) ---------- */
  let moderated = { grants: {}, bans: [], notice: null };

  async function loadModeration() {
    try {
      const res = await fetch(`${API_BASE}/api/moderation?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("bad status");
      const json = await res.json();
      const d = json && json.data && typeof json.data === "object" ? json.data : {};
      const notice = d.notice && typeof d.notice === "object" && d.notice.enabled && String(d.notice.text || "").trim() ? d.notice : null;
      moderated = {
        grants: d.grants && typeof d.grants === "object" && !Array.isArray(d.grants) ? d.grants : {},
        bans: Array.isArray(d.bans) ? d.bans.filter(b => b && typeof b === "object") : [],
        notice
      };
    } catch (e) { /* keep the previous data (or defaults) */ }
    return moderated;
  }

  /* ---------- role badges ---------- */
  function siteRoles() {
    const roles = bridge()?.state?.().roles;
    return Array.isArray(roles) && roles.length ? roles : GLOBAL_ROLES;
  }
  function mergeGrants(...sources) {
    const out = {};
    const roles = siteRoles();
    for (const src of sources) {
      if (!src || typeof src !== "object") continue;
      for (const [id, list] of Object.entries(src)) {
        const arr = Array.isArray(list) ? list : [];
        out[id] = roles.filter(r => (out[id] || []).includes(r) || arr.includes(r));
      }
    }
    return out;
  }
  let lastGrantsJson = "";
  function applyGrants() {
    const b = bridge();
    if (!b || typeof b.setGrants !== "function") return;
    /* The database moderation data is the source of truth for roles: additions and removals both apply. */
    const next = mergeGrants(moderated.grants);
    const json = JSON.stringify(next);
    if (json === lastGrantsJson) return;
    lastGrantsJson = json;
    b.setGrants(next);
  }

  /* ---------- site notice ---------- */
  let lastNoticeId = "\u0000";
  function renderNotice() {
    const old = $("#caNotice");
    if (old) old.remove();
    const n = moderated.notice;
    const id = n ? String(n.updatedAt || n.text) : "";
    if (id === lastNoticeId && !n) return;
    lastNoticeId = id;
    if (!n) return;
    let dismissed = "";
    try { dismissed = localStorage.getItem(NOTICE_KEY) || ""; } catch (e) { /* ignore */ }
    if (dismissed && dismissed === id) return;
    const header = $("header.top");
    if (!header) return;
    const wrap = document.createElement("div");
    wrap.id = "caNotice";
    wrap.className = "ca-notice";
    wrap.innerHTML = `<div class="ca-notice-box" role="status"><span class="ca-notice-icon" aria-hidden="true">📣</span><p>${esc(n.text)}</p><button type="button" id="caNoticeClose" aria-label="Dismiss notice" title="Dismiss">×</button></div>`;
    header.insertAdjacentElement("afterend", wrap);
    $("#caNoticeClose", wrap).onclick = () => {
      try { localStorage.setItem(NOTICE_KEY, id); } catch (e) { /* ignore */ }
      wrap.remove();
    };
  }

  /* ---------- bans ---------- */
  function banIsActive(b, now) {
    return !!b && !b.liftedAt && (!b.expiresAt || Number(b.expiresAt) > now);
  }
  function matchBan(b, ids, now) {
    if (!banIsActive(b, now)) return false;
    const value = String(b.value || "").toLowerCase();
    if (!value) return false;
    if (b.type === "username") return value === ids.nameKey;
    if (b.type === "email") return !!ids.emailHash && value === ids.emailHash;
    if (b.type === "playerId") return !!ids.playerId && value === ids.playerId;
    return false;
  }
  async function activeBanFor(profile) {
    if (!profile) return null;
    const now = Date.now();
    const ids = {
      nameKey: normName(profile.name),
      emailHash: profile.email ? await sha256(normEmail(profile.email)) : "",
      playerId: normName(profile.id)
    };
    return moderated.bans.find(b => matchBan(b, ids, now)) || null;
  }
  function expiryText(b) {
    return !b.expiresAt ? "This ban is permanent." : `This ban ends on ${fmtDate(b.expiresAt)}.`;
  }
  let shownBanKey = null;
  function hideBanModal() {
    const m = $("#caBanModal");
    if (m) m.classList.add("off");
    shownBanKey = null;
  }
  function showBanModal(profile, ban) {
    const key = `${profile.key}:${ban.id}:${ban.reason}:${ban.expiresAt || ""}`;
    if (shownBanKey === key && $("#caBanModal")) return;
    shownBanKey = key;
    let modal = $("#caBanModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "caBanModal";
      modal.className = "modal off";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "caBanTitle");
      document.body.appendChild(modal);
    }
    modal.innerHTML = `<div class="dialog">
        <div class="ca-ban-icon" aria-hidden="true">🚫</div>
        <h2 id="caBanTitle">Account banned</h2>
        <p>Your account <b>${esc(profile.name)}</b> cannot use Chess Arena right now.</p>
        <div class="ca-ban-reason"><b>Reason</b><span>${esc(ban.reason || "No reason was given.")}</span></div>
        <div class="ca-ban-meta muted"><small>${esc(expiryText(ban))}</small>${ban.createdAt ? `<small>Banned on ${esc(fmtDate(ban.createdAt))}</small>` : ""}</div>
        <button class="cta" type="button" id="caBanLogout">Log out and continue as guest</button>
        <p class="muted" style="font-size:.85rem">Think this is a mistake? Contact a Chess Arena admin.</p>
      </div>`;
    $("#caBanLogout", modal).onclick = () => {
      try { localStorage.removeItem("ca_current_user"); } catch (e) { /* ignore */ }
      location.reload();
    };
    modal.classList.remove("off");
  }
  async function enforceBans() {
    const profile = currentProfile();
    if (!profile) { hideBanModal(); return; }
    const ban = await activeBanFor(profile);
    if (ban) showBanModal(profile, ban); else hideBanModal();
  }

  /* Hook called by script.js before a local login or sign-up completes. */
  window.ChessArenaBeforeLogin = async ({ key, name, email, profile }) => {
    await loadModeration();
    const ids = {
      nameKey: normName(key || name),
      emailHash: email ? await sha256(normEmail(email)) : "",
      playerId: normName(profile?.id)
    };
    const now = Date.now();
    const ban = moderated.bans.find(b => matchBan(b, ids, now));
    if (!ban) return "";
    const until = !ban.expiresAt ? "permanent" : `until ${fmtDate(ban.expiresAt)}`;
    return `🚫 This account is banned (${until}). Reason: ${ban.reason || "No reason was given."}`;
  };

  /* ---------- refresh loop ---------- */
  function applyState() {
    applyGrants();
    const noticeId = moderated.notice ? String(moderated.notice.updatedAt || moderated.notice.text) : "";
    if (noticeId !== lastNoticeId || (!moderated.notice && lastNoticeId === "\u0000")) {
      lastNoticeId = noticeId;
      renderNotice();
    }
  }
  async function refreshAll() {
    await loadModeration();
    applyState();
    await enforceBans();
    await refreshAdminTab(true);
  }
  window.ChessArenaAdminRefresh = refreshAll;

  /* Admin abilities: only accounts whose email is on the admin list in Neon
     (checked through the API Worker) see the Admin tab. The old in-page admin
     view stays hidden. script.js also toggles #adminTab from its own old admin
     list, so a MutationObserver keeps our answer in control. */
  function syncAdminTab() {
    const oldView = $("#v-admin");
    if (oldView && !oldView.classList.contains("off")) oldView.classList.add("off");
    const tab = $("#adminTab");
    if (tab && adminInfo.admin === tab.classList.contains("off")) tab.classList.toggle("off", !adminInfo.admin);
  }
  for (const el of [$("#adminTab"), $("#v-admin")]) {
    if (el) new MutationObserver(syncAdminTab).observe(el, { attributes: true, attributeFilter: ["class"] });
  }
  async function refreshAdminTab(force = false) {
    await checkAdmin(force);
    syncAdminTab();
  }
  syncAdminTab();

  /* The Admin tab opens the new panel, for admin accounts only. */
  document.addEventListener("click", e => {
    const tab = e.target.closest && e.target.closest("#adminTab");
    if (!tab) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (adminInfo.admin) location.href = "admin/";
  }, true);

  /* ---------- boot ---------- */
  applyState();
  refreshAll().then(() => {
    setInterval(() => { if (!document.hidden) refreshAll(); }, REFRESH_MS);
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshAll(); });
  window.addEventListener("storage", e => { if (e.key === "ca_current_user" || e.key === "chessArenaProfilesV2" || e.key === "ca_account_session" || e.key === null) refreshAll(); });
  window.addEventListener("pageshow", () => refreshAll());
  const authForm = $("#authForm");
  if (authForm) authForm.addEventListener("submit", () => setTimeout(refreshAll, 900));
  const accountBtn = $("#accountBtn");
  if (accountBtn) accountBtn.addEventListener("click", () => setTimeout(refreshAll, 450));
})();
