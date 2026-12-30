/*!
 * Chess Arena — Groups add-on (site side)
 *
 * Adds the Groups tab to Chess Arena:
 *   - Create a group or join one with a 6-character code
 *   - See every group ranked by overall score
 *   - Each member's wins in online and Offline 1v1 games add +1 to the group
 *     score; each loss subtracts 1; draws add 0. Games against the computer and
 *     pass-and-play games do not count.
 *
 * Groups and scores live in Neon Postgres and are read and written through the
 * Chess Arena API Worker (worker/chess-arena-api.js).
 */
(() => {
  "use strict";
  if (window.__chessArenaGroups) return;
  window.__chessArenaGroups = true;

  const DEFAULT_API = "https://chess-arena-api.arnavjug-04f.workers.dev";
  const API_BASE = window.CA_API_BASE || DEFAULT_API;
  const PROFILE_KEY = "chessArenaProfilesV2";
  const REFRESH_MS = 60000;
  const PLAYER_RE = /^[0-9a-f]{16}$/;

  const $ = (s, root = document) => root.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const readJSON = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (e) { return fallback; } };
  const normName = v => String(v || "").trim().toLowerCase();

  function currentProfile() {
    const key = localStorage.getItem("ca_current_user") || "";
    const profiles = readJSON(PROFILE_KEY, {});
    const p = key && profiles[key];
    return p ? { key, ...p } : null;
  }
  function player() {
    const p = currentProfile();
    const id = normName(p && p.id);
    return p && PLAYER_RE.test(id) ? { id, name: p.name || "Player" } : null;
  }
  async function ensurePlayer() {
    const p = currentProfile();
    if (!p) return null;
    if (!PLAYER_RE.test(normName(p.id)) && window.ChessArena && typeof window.ChessArena.ensureId === "function") {
      try { await window.ChessArena.ensureId(); } catch (e) { /* ignore */ }
    }
    return player();
  }
  async function api(path, options = {}) {
    const init = { method: options.method || "GET", cache: "no-store", headers: {} };
    if (options.body) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(options.body); }
    let res;
    try { res = await fetch(API_BASE + path, init); }
    catch (e) { throw new Error("Could not reach the groups service. Check your connection and try again."); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok || !data || data.error) throw new Error((data && data.error) || "The groups service did not answer. Try again soon.");
    return data;
  }

  /* ---------- styles (follow the site's shared visual system) ---------- */
  const style = document.createElement("style");
  style.id = "caGroupsStyle";
  style.textContent = `
#v-groups .group-intro{max-width:780px;color:var(--muted);margin:0 0 6px}
.group-intro b{color:var(--text)}
.group-note{font-size:.85rem;margin:8px 0 0}
.empty-note{margin:6px 0;color:var(--muted)}
.group-row{padding:14px 0;border-bottom:1px solid var(--line)}
.group-row:first-child{padding-top:4px}
.group-row:last-child{border-bottom:0;padding-bottom:2px}
.group-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.group-rank{width:40px;height:40px;flex:0 0 40px;border-radius:12px;background:var(--bg2);display:grid;place-items:center;font-weight:850;color:var(--muted)}
.group-rank.top{color:var(--accent);border:1px solid var(--accent)}
.group-title{flex:1;min-width:170px}
.group-title b{display:block;font-size:1.05rem;line-height:1.35;overflow-wrap:anywhere}
.group-title small{display:block;color:var(--muted);margin-top:2px;line-height:1.4}
.group-score{font-weight:850;font-size:1.4rem;min-width:52px;text-align:right;font-variant-numeric:tabular-nums}
.group-score.pos{color:var(--accent)}
.group-score.neg{color:#ff8a8a}
.group-actions{display:flex;gap:2px;align-items:center}
.group-actions .text-button{font-size:.85rem}
.group-members{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 0 50px}
.group-chip{display:inline-flex;gap:6px;align-items:baseline;background:var(--bg2);border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-size:.8rem;line-height:1.4}
.group-chip.you{border-color:var(--accent)}
.group-chip b{font-weight:750}
.group-code{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0 0 50px;font-size:.85rem;color:var(--muted)}
.group-code code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--bg2);border:1px solid var(--line);border-radius:8px;padding:3px 9px;color:var(--text);font-weight:750;letter-spacing:.1em}
.group-code .text-button{font-size:.82rem;padding:2px 4px}
.ca-group-toast{position:fixed;right:18px;bottom:18px;z-index:60;max-width:min(360px,calc(100vw - 36px));background:var(--card);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:14px;padding:11px 15px;box-shadow:0 12px 40px #0008;font-weight:650;line-height:1.4;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .18s,transform .18s}
.ca-group-toast.on{opacity:1;transform:none}
@media(max-width:600px){.group-members,.group-code{margin-left:0}.group-score{font-size:1.25rem}}
`;
  document.head.appendChild(style);

  /* ---------- markup ---------- */
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `
<section class="view off" id="v-groups">
  <h1>Groups</h1>
  <p class="group-intro">Create a group or join one with a code. Every win by a member in an <b>online game</b> or an <b>Offline 1v1</b> game adds <b>+1</b> to the group score. Every loss subtracts <b>1</b>. Draws add 0. Games against the computer and pass-and-play games do not count.</p>
  <div class="grid2">
    <div class="card">
      <h2>Create a group</h2>
      <div class="row2">
        <input id="groupName" maxlength="30" placeholder="Group name" autocomplete="off" aria-label="Group name">
        <button class="cta" id="groupCreate" type="button">Create group</button>
      </div>
      <div class="error" id="groupCreateError"></div>
      <p class="muted group-note" id="groupCreateHint"></p>
    </div>
    <div class="card">
      <h2>Join with a code</h2>
      <div class="row2">
        <input id="groupCode" maxlength="8" placeholder="6-letter code" autocomplete="off" spellcheck="false" aria-label="Group code" style="text-transform:uppercase;letter-spacing:.08em">
        <button class="cta" id="groupJoin" type="button">Join group</button>
      </div>
      <div class="error" id="groupJoinError"></div>
      <p class="muted group-note">Ask a member for the group's join code. Members see the code in the list below.</p>
    </div>
  </div>
  <div class="card">
    <h2>All groups</h2>
    <p class="muted group-note" style="margin:0 0 4px">Ranked by overall score — wins minus losses from every member (online and Offline 1v1 games).</p>
    <div id="groupList"><p class="empty-note">Loading groups…</p></div>
    <div class="error" id="groupError"></div>
  </div>
</section>`);

  const nav = $("#nav");
  const friendsBtn = nav ? nav.querySelector('button[data-view="friends"]') : null;
  if (friendsBtn) friendsBtn.insertAdjacentHTML("beforebegin", `<button data-view="groups">Groups</button>`);
  else if (nav) nav.insertAdjacentHTML("beforeend", `<button data-view="groups">Groups</button>`);

  /* ---------- rendering ---------- */
  let lastGroups = [];
  let loaded = false;
  const viewEl = $("#v-groups");
  const viewVisible = () => !!(viewEl && !viewEl.classList.contains("off"));

  const scoreText = n => (n > 0 ? `+${n}` : String(n));

  function memberChip(m) {
    const draws = m.draws ? `–${m.draws}D` : "";
    return `<span class="group-chip${m.you ? " you" : ""}"><b>${esc(m.name)}</b>${m.you ? " (you)" : ""} <span class="muted">${m.wins}W–${m.losses}L${draws} (${scoreText(m.points)})</span></span>`;
  }
  function groupRow(g, index) {
    const scoreClass = g.score > 0 ? "pos" : g.score < 0 ? "neg" : "";
    const rankClass = index === 0 && g.score > 0 ? " top" : "";
    const members = g.members.length ? g.members.map(memberChip).join("") : `<span class="muted">No members yet.</span>`;
    const actions = g.mine
      ? `<div class="group-actions">${g.isOwner ? `<button class="text-button" data-group-delete="${g.id}" type="button">Delete</button>` : ""}<button class="text-button" data-group-leave="${g.id}" type="button">Leave</button></div>`
      : "";
    const code = g.mine && g.code
      ? `<div class="group-code">Join code: <code>${esc(g.code)}</code><button class="text-button" data-group-copy="${esc(g.code)}" type="button">Copy</button></div>`
      : "";
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const record = `${plural(g.memberCount, "member", "members")} · ${plural(g.wins, "win", "wins")}, ${plural(g.losses, "loss", "losses")}${g.draws ? `, ${plural(g.draws, "draw", "draws")}` : ""}${g.mine ? ` · ${g.isOwner ? "you own this group" : "you are a member"}` : ""}`;
    return `<div class="group-row">
      <div class="group-head">
        <span class="group-rank${rankClass}">#${index + 1}</span>
        <div class="group-title"><b>${esc(g.name)}</b><small>${esc(record)}</small></div>
        ${actions}
        <span class="group-score ${scoreClass}" title="Overall score: wins minus losses">${scoreText(g.score)}</span>
      </div>
      <div class="group-members">${members}</div>
      ${code}
    </div>`;
  }
  function renderGroups() {
    const box = $("#groupList");
    if (!loaded) return;
    box.innerHTML = lastGroups.length
      ? lastGroups.map(groupRow).join("")
      : `<p class="empty-note">No groups yet. Create the first one and share its code with your friends.</p>`;
  }
  function updateHint() {
    const hint = $("#groupCreateHint");
    if (hint) hint.textContent = currentProfile() ? "You join the group when you create it. Share its join code with friends." : "Log in or create a Chess Arena account to create or join a group.";
  }
  async function loadGroups(quiet = false) {
    const err = $("#groupError");
    if (!quiet) err.textContent = "";
    const p = player();
    try {
      const data = await api(`/api/groups${p ? `?player=${p.id}` : ""}`);
      lastGroups = Array.isArray(data.groups) ? data.groups : [];
      loaded = true;
      renderGroups();
    } catch (e) {
      if (!quiet || !loaded) {
        loaded = true;
        lastGroups = [];
        $("#groupList").innerHTML = `<p class="empty-note">Groups are not available right now. Try again soon.</p>`;
        err.textContent = e.message || "";
      }
    }
    updateHint();
  }

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(msg) {
    let el = $("#caGroupToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "caGroupToast";
      el.className = "ca-group-toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("on"), 3800);
  }

  /* ---------- actions ---------- */
  const needLogin = "Log in or create a Chess Arena account first.";
  const noId = "Your player ID is not ready yet. Open the Friends tab once, then try again.";

  $("#groupCreate").onclick = async () => {
    const err = $("#groupCreateError");
    err.textContent = "";
    if (!currentProfile()) { err.textContent = needLogin; return; }
    const name = $("#groupName").value.replace(/\s+/g, " ").trim();
    if (name.length < 2) { err.textContent = "Use 2 to 30 characters for the group name."; return; }
    const p = await ensurePlayer();
    if (!p) { err.textContent = noId; return; }
    const btn = $("#groupCreate");
    btn.disabled = true;
    try {
      const data = await api("/api/groups/create", { method: "POST", body: { name, playerId: p.id, playerName: p.name } });
      $("#groupName").value = "";
      toast(`Group "${data.group.name}" created. Join code: ${data.group.code}`);
      await loadGroups();
    } catch (e) { err.textContent = e.message; }
    finally { btn.disabled = false; }
  };
  $("#groupJoin").onclick = async () => {
    const err = $("#groupJoinError");
    err.textContent = "";
    if (!currentProfile()) { err.textContent = needLogin; return; }
    const code = $("#groupCode").value.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) { err.textContent = "Enter the group's join code."; return; }
    const p = await ensurePlayer();
    if (!p) { err.textContent = noId; return; }
    const btn = $("#groupJoin");
    btn.disabled = true;
    try {
      const data = await api("/api/groups/join", { method: "POST", body: { code, playerId: p.id, playerName: p.name } });
      $("#groupCode").value = "";
      toast(data.already ? `You are already in "${data.group.name}".` : `Joined "${data.group.name}".`);
      await loadGroups();
    } catch (e) { err.textContent = e.message; }
    finally { btn.disabled = false; }
  };
  $("#groupList").addEventListener("click", async e => {
    const err = $("#groupError");
    err.textContent = "";
    const copy = e.target.closest("[data-group-copy]");
    if (copy) {
      const code = copy.dataset.groupCopy;
      try { await navigator.clipboard.writeText(code); toast(`Copied join code ${code}.`); }
      catch (ex) { toast(`Join code: ${code}`); }
      return;
    }
    const leave = e.target.closest("[data-group-leave]");
    const del = e.target.closest("[data-group-delete]");
    if (!leave && !del) return;
    const target = leave || del;
    const g = lastGroups.find(x => x.id === Number(leave ? target.dataset.groupLeave : target.dataset.groupDelete));
    if (!g) return;
    const p = await ensurePlayer();
    if (!p) { err.textContent = needLogin; return; }
    if (leave) {
      if (!confirm(`Leave "${g.name}"? Your wins and losses will be removed from the group score.`)) return;
      try {
        await api("/api/groups/leave", { method: "POST", body: { groupId: g.id, playerId: p.id } });
        toast(`Left "${g.name}".`);
        await loadGroups();
      } catch (ex) { err.textContent = ex.message; }
      return;
    }
    if (!confirm(`Delete "${g.name}"? This removes the group, its members and its score for everyone.`)) return;
    try {
      await api("/api/groups/delete", { method: "POST", body: { groupId: g.id, playerId: p.id } });
      toast(`Deleted "${g.name}".`);
      await loadGroups();
    } catch (ex) { err.textContent = ex.message; }
  });

  /* Called by script.js (online games) and offline1v1.js (Offline 1v1 games)
     when a game ends. Each win adds +1 to every group the player is in; each
     loss subtracts 1; draws add 0. Bot and pass-and-play games do not call it. */
  window.ChessArenaOnGameEnd = async info => {
    let playerId = normName(info && info.playerId);
    const result = String((info && info.result) || "");
    if (!["win", "loss", "draw"].includes(result)) return;
    if (!PLAYER_RE.test(playerId)) {
      const p = await ensurePlayer();
      if (!p) return;
      playerId = p.id;
    }
    try {
      const data = await api("/api/groups/result", { method: "POST", body: { playerId, name: info.name || "Player", result } });
      const updated = Array.isArray(data.updated) ? data.updated : [];
      if (!updated.length) return;
      const delta = result === "win" ? "+1" : result === "loss" ? "−1" : "0";
      const parts = updated.map(g => `${g.name} now ${scoreText(g.score)}`);
      toast(`Group score ${delta} (${result}): ${parts.join(" · ")}`);
      if (loaded || viewVisible()) await loadGroups(true);
    } catch (e) { /* groups must never break a game */ }
  };

  /* ---------- refresh ---------- */
  document.addEventListener("click", e => {
    if (e.target.closest && e.target.closest('[data-view="groups"],[data-open="groups"]')) { updateHint(); loadGroups(); }
  });
  window.addEventListener("storage", e => {
    if (e.key === "ca_current_user" || e.key === PROFILE_KEY || e.key === null) { updateHint(); if (viewVisible()) loadGroups(true); }
  });
  window.addEventListener("pageshow", () => { updateHint(); if (viewVisible()) loadGroups(true); });
  setInterval(() => { if (viewVisible() && !document.hidden) loadGroups(true); }, REFRESH_MS);
  updateHint();
  if (viewVisible()) loadGroups();
})();
