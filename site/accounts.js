/*!
 * Chess Arena — Accounts add-on (site side)
 *
 * Every Chess Arena account lives in Neon Postgres and is reached through the
 * Chess Arena API Worker:
 *   - Sign-up creates the account in Neon (password stored as a salted hash).
 *   - Login checks the password on the server and starts a 30-day session.
 *   - Profile data (ratings, records, player ID, friends) syncs to Neon after
 *     it changes, so the same account works on every device.
 *   - Older browser-only accounts are moved to Neon on their next login when
 *     the saved password matches. Local-only sessions are logged out on load.
 */
(() => {
  "use strict";
  if (window.__chessArenaAccounts) return;
  window.__chessArenaAccounts = true;

  const DEFAULT_API = "https://chess-arena-api.arnavjug-04f.workers.dev";
  const API_BASE = window.CA_API_BASE || DEFAULT_API;
  const PROFILE_KEY = "chessArenaProfilesV2";
  const USER_KEY = "ca_current_user";
  const SESSION_KEY = "ca_account_session";
  const USERNAME_RE = /^[\w-]{3,18}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const SYNC_DELAY_MS = 1200;

  const readJSON = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (e) { return fallback; } };
  const writeJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ } };

  function readSession() {
    const s = readJSON(SESSION_KEY, null);
    return s && typeof s.token === "string" && s.token && typeof s.key === "string" && s.key ? s : null;
  }
  function setSession(key, token) { writeJSON(SESSION_KEY, { key, token }); }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ } }

  async function api(path, { method = "GET", body, token } = {}) {
    const headers = {};
    const init = { method, cache: "no-store", headers };
    if (body !== undefined) { headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    if (token) headers.Authorization = "Bearer " + token;
    let res;
    try { res = await fetch(API_BASE + path, init); }
    catch (e) { throw new Error("Could not reach the account service. Check your connection and try again."); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return { ok: res.ok, status: res.status, data };
  }

  function normalizeProfile(raw, fallbackName) {
    const p = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const ratings = p.ratings && typeof p.ratings === "object" ? p.ratings : {};
    const num = (v, def) => { const n = Number(v); return Number.isFinite(n) ? n : def; };
    return {
      ...p,
      name: String(p.name || fallbackName),
      email: String(p.email || ""),
      ratings: { bullet: num(ratings.bullet, 800), blitz: num(ratings.blitz, 800), rapid: num(ratings.rapid, 800), daily: num(ratings.daily, 800) },
      wins: num(p.wins, 0),
      losses: num(p.losses, 0),
      draws: num(p.draws, 0),
      completed: p.completed && typeof p.completed === "object" ? p.completed : {},
      games: Array.isArray(p.games) ? p.games : []
    };
  }

  async function legacyHash(password) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
  }

  /* Called by script.js when the login / sign-up form is sent. Every account is
     created in Neon. An older browser-only account is moved to Neon on login
     when its password matches the one saved in this browser. */
  async function authenticate({ mode, name, key: rawKey, email, password }) {
    const typedName = String(name || "").trim();
    const key = String(rawKey || typedName).trim().toLowerCase();
    const pass = String(password || "");
    if (!USERNAME_RE.test(typedName)) return { error: "Use 3–18 letters, numbers, _ or - for your username." };
    if (pass.length < 6) return { error: "Use at least 6 characters for your password." };
    const profiles = readJSON(PROFILE_KEY, {});
    const local = profiles[key] && typeof profiles[key] === "object" ? profiles[key] : null;

    if (mode === "signup") {
      const cleanEmail = String(email || "").trim().toLowerCase();
      if (cleanEmail && !EMAIL_RE.test(cleanEmail)) return { error: "Enter a valid email address, or leave it empty." };
      const res = await api("/api/accounts/signup", { method: "POST", body: { name: typedName, email: cleanEmail, password: pass } });
      if (!res.ok) return { error: (res.data && res.data.error) || "Could not create the account. Try again." };
      if (!res.data || !res.data.token || !res.data.profile) return { error: "The account service sent an unexpected answer. Try again." };
      setSession(key, res.data.token);
      return { profile: normalizeProfile(res.data.profile, typedName) };
    }

    let res = await api("/api/accounts/login", { method: "POST", body: { name: typedName, password: pass } });
    if (!res.ok && res.status === 401 && local && local.passwordHash && local.passwordHash === await legacyHash(pass)) {
      /* Browser-only account from the old site: create it in Neon with the same details. */
      const localEmail = String(local.email || "").trim().toLowerCase();
      res = await api("/api/accounts/signup", { method: "POST", body: { name: typedName, email: EMAIL_RE.test(localEmail) ? localEmail : "", password: pass, profile: local } });
      if (!res.ok) return { error: (res.data && res.data.error) || "That username already has an account. Check the password, or sign up with a new username." };
    }
    if (!res.ok) return { error: (res.data && res.data.error) || "Username or password is incorrect." };
    if (!res.data || !res.data.token || !res.data.profile) return { error: "The account service sent an unexpected answer. Try again." };
    setSession(key, res.data.token);
    return { profile: normalizeProfile(res.data.profile, typedName) };
  }

  async function logout() {
    const s = readSession();
    clearSession();
    if (!s || !s.token) return;
    try {
      await fetch(API_BASE + "/api/accounts/logout", { method: "POST", cache: "no-store", keepalive: true, headers: { Authorization: "Bearer " + s.token } });
    } catch (e) { /* the local session is already cleared */ }
  }

  /* ---------- profile sync (ratings, records, player ID, friends) ---------- */
  let syncTimer = null, syncing = false, syncAgain = false;
  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushProfile, SYNC_DELAY_MS);
  }
  async function pushProfile() {
    const s = readSession(), current = localStorage.getItem(USER_KEY) || "";
    if (!s || !current || s.key !== current) return;
    const profiles = readJSON(PROFILE_KEY, {});
    const profile = profiles[current];
    if (!profile || typeof profile !== "object") return;
    if (syncing) { syncAgain = true; return; }
    syncing = true;
    try {
      const res = await api("/api/accounts/sync", { method: "POST", body: { profile }, token: s.token });
      if (res.status === 401) {
        clearSession();
        if ((localStorage.getItem(USER_KEY) || "") === current) signOutLocally();
      }
    } catch (e) { /* offline: the next change or login will sync again */ }
    finally {
      syncing = false;
      if (syncAgain) { syncAgain = false; scheduleSync(); }
    }
  }
  window.ChessArenaOnProfileSave = () => scheduleSync();

  function signOutLocally() {
    try { localStorage.removeItem(USER_KEY); } catch (e) { /* ignore */ }
    if (window.ChessArena && typeof window.ChessArena.signOut === "function") window.ChessArena.signOut();
    else if (window.ChessArena && typeof window.ChessArena.refresh === "function") window.ChessArena.refresh();
  }

  /* ---------- boot: only accounts with a live Neon session stay logged in ---------- */
  (async function boot() {
    const current = localStorage.getItem(USER_KEY) || "";
    const s = readSession();
    if (!current) { if (s) await logout(); return; }
    if (!s || s.key !== current) {
      /* Browser-only account from the old site: log out here. Logging in again moves it to Neon. */
      signOutLocally();
      return;
    }
    try {
      const res = await api("/api/accounts/me", { token: s.token });
      if (res.status === 401) {
        clearSession();
        if ((localStorage.getItem(USER_KEY) || "") === current) signOutLocally();
      }
    } catch (e) { /* service offline: keep the local session until the next check */ }
  })();

  window.ChessArenaAccounts = { authenticate, logout, version: 1 };
})();
