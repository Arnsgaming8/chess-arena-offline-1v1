(() => {
"use strict";
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
if (typeof Chess === "undefined") { alert("Chess library did not load. Check your internet connection and reload."); return; }
const ROSTER = typeof BOTS === "undefined" ? [] : BOTS;
const KEY = "chessArenaProfilesV2";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
let profiles = read(), user = localStorage.getItem("ca_current_user") || "";
if (!profiles[user]) user = "";
const save = () => {
  localStorage.setItem(KEY, JSON.stringify(profiles));
  if (typeof window.ChessArenaOnProfileSave === "function") {
    try { window.ChessArenaOnProfileSave(); } catch (e) {}
  }
};
const me = () => profiles[user];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pick = a => a[Math.floor(Math.random() * a.length)];

let game = new Chess(), picked = "dev", mode = "bot", bot = null, human = "w", flipped = false;
let sel = null, targets = [], over = true, rated = false, busy = false, run = 0;
let clocks = { w: 0, b: 0 }, minutes = 5, last = 0, timer = null, authMode = "signup";

const live = () => !over && rated && game.history().length > 0;
function forfeit() {
  if (!live()) return;
  if (mode === "online") conn?.send({ resign: true });
  finish(human === "w" ? "b" : "w", "by leaving");
  $("#resultModal").classList.add("off");
}
function abandon() {
  if (live() && !confirm("This rated game will count as a loss. Continue?")) return false;
  forfeit(); return true;
}
window.addEventListener("pagehide", forfeit);

function show(name) {
  if (name !== "game" && !abandon()) return;
  if (name !== "game") over = true;
  $$(".view").forEach(v => v.classList.toggle("off", v.id !== "v-" + name));
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.view === name));
  if (name !== "game") { stop(); if (mode === "online") hangUp(); }
  renderMenus();
}
const BADGES = [
  ["🥇", "First win", p => p.wins >= 1], ["🔥", "10 wins", p => p.wins >= 10],
  ["♟️", "25 games", p => p.wins + p.losses + p.draws >= 25], ["🤝", "First draw", p => p.draws >= 1],
  ["📈", "1000 rating", p => Object.values(p.ratings).some(r => r >= 1000)],
  ["🤖", "Beat GM Vasu", p => p.completed.Vasu], ["👑", "Beat every bot", p => ROSTER.every(b => p.completed[b.id])],
  ["📱", "QR duelist", p => p.online >= 1]
];
function renderMenus() {
  const p = me();
  $("#accountBtn").textContent = p ? `👤 ${p.name} · Log out` : "Log in / Sign up";
  $("#playerSummary").innerHTML = p
    ? `<b>${esc(p.name)}</b><br><small>${p.wins} wins, ${p.losses} losses, ${p.draws} draws</small>`
    : "<p>Playing as a guest. Sign up to save ratings.</p>";
  if (p) $("#playerSummary").innerHTML += `<div class="mini-ratings">${BADGES.map(([icon, name, earned]) => `<span style="opacity:${earned(p) ? 1 : .35}">${earned(p) ? icon : "🔒"} ${name}</span>`).join("")}</div>`;
  $("#recentGames").innerHTML = p?.games.length
    ? p.games.slice(0, 6).map(g => `<div class="recent-row"><b>${esc(g.result)}</b><span>${esc(g.opponent)}</span><small>${esc(g.date)}</small></div>`).join("")
    : "No completed games yet.";
  $("#ratingTiles").innerHTML = ["bullet", "blitz", "rapid", "daily"].map(k => `<div class="tile"><small>${k}</small><br><strong>${p ? p.ratings[k] : "—"}</strong></div>`).join("");
  $("#challengeList").innerHTML = ROSTER.map(b => `<div class="challenge-card"><div class="bot-icon">${b.av}</div><div class="challenge-copy"><b>${b.name}</b><small>${b.role}, ${b.elo}</small><p>${p?.completed[b.id] ? "Completed ✓" : "Win to complete."}</p></div><button class="cta" data-challenge="${b.id}">Challenge</button></div>`).join("");
  const completed = p ? ROSTER.filter(b => p.completed[b.id]).length : 0;
  const total = ROSTER.length;
  const percent = total ? Math.round(completed / total * 100) : 0;
  $("#challengeSummary").innerHTML = `<div class="challenge-progress-copy"><strong>${completed} / ${total} completed</strong><small>${p ? "Bot challenge progress" : "Log in to save progress"}</small></div><div class="challenge-progress-track" role="progressbar" aria-label="Bot challenges completed" aria-valuemin="0" aria-valuemax="${total || 1}" aria-valuenow="${completed}"><span class="challenge-progress-fill" style="width:${percent}%"></span></div>`;
  $("#opponentChoices").innerHTML = [...ROSTER, { id: "two", name: "Two players", role: "Same device", av: "👥" }]
    .map(b => `<button class="opponent ${picked === b.id ? "selected" : ""}" data-bot="${b.id}"><span>${b.av}</span><b>${b.name}</b><small>${b.role}</small><em>${b.elo || ""}</em></button>`).join("");
}

function start(kind, color) {
  stop(); run++;
  game = new Chess(); over = false; busy = false; sel = null; targets = [];
  mode = color ? "online" : picked === "two" && !kind ? "two" : "bot";
  bot = mode !== "bot" ? null : ROSTER.find(b => b.id === (kind === "coach" || kind === "review" ? "jasmin" : picked)) || ROSTER[0];
  const c = $("#playColor").value;
  human = color ? color : mode === "two" ? "w" : c === "r" ? pick(["w", "b"]) : c;
  flipped = human === "b";
  minutes = color ? onlineMin : kind ? 0 : +$("#timeControl").value;
  clocks = { w: minutes * 60, b: minutes * 60 };
  rated = !kind && !!me() && (mode === "bot" || (mode === "online" && !!opp?.rating));
  $("#coachPanel").classList.toggle("off", !bot);
  $("#coachChat").innerHTML = "";
  if (bot) say("start");
  $("#resultModal").classList.add("off");
  $("#reviewPanel").classList.add("off"); rev = null;
  show("game"); render();
  last = Date.now(); if (minutes) timer = setInterval(tick, 250);
  botTurn();
}
function stop() { clearInterval(timer); timer = null; }
function tick() {
  const now = Date.now(), t = game.turn();
  if (over || !minutes) return;
  clocks[t] = Math.max(0, clocks[t] - (now - last) / 1000); last = now;
  if (!clocks[t] && !(mode === "online" && t !== human)) { if (mode === "online") conn?.send({ flag: true }); finish(t === "w" ? "b" : "w", "on time"); }
  drawClocks();
}
function drawClocks() {
  const bottom = flipped ? "b" : "w", top = flipped ? "w" : "b";
  for (const [id, c] of [["#whiteClock", bottom], ["#blackClock", top]]) {
    const n = Math.ceil(clocks[c]);
    $(id).textContent = minutes ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : "—";
    $(id).classList.toggle("active", !over && game.turn() === c);
  }
  const label = c => mode === "two" ? (c === "w" ? "White" : "Black") : c === human ? "You" : bot?.name || "Opponent";
  const tag = c => mode !== "two" && c === human ? [label(c), ...badgesOf(me()?.id)].join(" · ") : mode === "online" ? [opp.name, ...(opp.verified ? badgesOf(opp.id) : [])].join(" · ") : label(c);
  $("#topPlayer b").textContent = tag(top); $("#bottomPlayer b").textContent = tag(bottom);
}
function pieceImage(type, color) {
  const piece = `${color}${type}`;
  const src = `https://images.chesscomfiles.com/chess-themes/pieces/neo/300/${piece}.png`;
  return `<img class="piece ${color === "w" ? "white-piece" : "black-piece"}" src="${src}" alt="" aria-hidden="true" draggable="false" decoding="async">`;
}
const homePieceTypes = { "♟": "p", "♜": "r", "♞": "n", "♝": "b", "♛": "q", "♚": "k", "♙": "p", "♖": "r", "♘": "n", "♗": "b", "♕": "q", "♔": "k" };
document.querySelectorAll("#home-board .home-chess-piece").forEach(el => {
  const type = homePieceTypes[el.textContent.trim()];
  const color = el.classList.contains("white-piece") ? "w" : "b";
  if (type) el.innerHTML = pieceImage(type, color);
});
document.querySelectorAll("#promotionOptions [data-piece]").forEach(button => {
  button.innerHTML = pieceImage(button.dataset.piece, "w");
});

function render() {
  const board = $("#board"), prev = game.history({ verbose: true }).pop();
  board.classList.remove("mate-scene");
  board.innerHTML = "";
  for (let i = 0; i < 64; i++) {
    const n = flipped ? 63 - i : i, r = Math.floor(n / 8), f = n % 8;
    const sq = "abcdefgh"[f] + (8 - r), p = game.get(sq), el = document.createElement("button");
    el.className = `square ${(r + f) % 2 ? "dark" : "light"}`;
    el.dataset.square = sq; el.setAttribute("aria-label", sq);
    if (sel === sq) el.classList.add("selected");
    if (targets.includes(sq)) el.classList.add(p ? "capture" : "target");
    if (prev && (prev.from === sq || prev.to === sq)) el.classList.add("last");
    if (p) el.innerHTML = pieceImage(p.type, p.color);
    board.append(el);
  }
  const h = game.history();
  $("#moveList").innerHTML = h.map((m, i) => i % 2 ? "" : `<li>${m} <span class="black-san">${h[i + 1] || ""}</span></li>`).join("");
  if (!over) $("#gameStatus").textContent = `${game.turn() === "w" ? "White" : "Black"} to move${game.in_check() ? ", check!" : ""}`;
  drawClocks();
}
function say(key, best = "") {
  const line = bot?.L[key]; if (!line) return;
  const p = document.createElement("p");
  p.textContent = `${bot.av} ${pick(line).replace("{best}", best)}`;
  $("#coachChat").append(p); $("#coachChat").scrollTop = 1e6;
}

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
function evaluate() {
  let score = 0;
  game.board().forEach((row, r) => row.forEach((p, f) => {
    if (!p) return;
    const centre = p.type === "k" ? 0 : 14 - 2 * (Math.abs(3.5 - r) + Math.abs(3.5 - f));
    score += (p.color === game.turn() ? 1 : -1) * (VALUE[p.type] + centre);
  }));
  return score;
}
const ordered = () => game.moves({ verbose: true }).sort((a, b) => (VALUE[b.captured] || 0) - (VALUE[a.captured] || 0));
function search(depth, a, b) {
  if (!depth) return evaluate();
  const moves = ordered();
  if (!moves.length) return game.in_check() ? -100000 - depth : 0;
  for (const m of moves) {
    game.move(m);
    const s = -search(depth - 1, -b, -a);
    game.undo();
    if (s >= b) return s;
    if (s > a) a = s;
  }
  return a;
}
function analyse(depth) {
  return ordered().map(m => {
    game.move(m); const s = -search(depth - 1, -Infinity, Infinity); game.undo();
    return { m, s };
  }).sort((x, y) => y.s - x.s);
}
function botTurn() {
  if (over || mode !== "bot" || game.turn() === human) return;
  busy = true; const id = run;
  setTimeout(() => {
    if (id !== run || over) return;
    const level = $("#difficulty").value, shift = level === "easy" ? -1 : level === "hard" ? 1 : 0;
    const depth = Math.max(1, Math.min(3, bot.depth + shift));
    const blunder = Math.max(0, bot.blunder - shift * .15), margin = bot.margin * (1 - shift / 2);
    let choice;
    if (Math.random() < blunder) choice = pick(game.moves({ verbose: true }));
    else { const list = analyse(depth); choice = pick(list.filter(x => x.s >= list[0].s - margin)).m; }
    tick(); if (over) return;
    busy = false; play(choice);
  }, 350);
}
function play(move) {
  const done = game.move(move); if (!done) return;
  last = Date.now(); sel = null; targets = [];
  if (bot && bot.talk) {
    const mine = done.color !== human;
    if (done.captured) say(mine ? "cap" : "lost"); else if (mine && game.in_check()) say("check");
  }
  if (game.in_checkmate()) {
    busy = true;
    render();
    playMateCutscene(done, done.color);
    setTimeout(() => finish(done.color, "by checkmate"), 1250);
    return;
  }
  if (game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) finish(null, "");
  render(); botTurn();
}
function playMateCutscene(move, winner) {
  const board = $("#board"), from = board.querySelector(`[data-square="${move.from}"]`), to = board.querySelector(`[data-square="${move.to}"]`);
  if (!from || !to) return;
  const fromBox = from.getBoundingClientRect(), toBox = to.getBoundingClientRect();
  const piece = to.querySelector(".piece");
  if (piece) {
    piece.style.setProperty("--strike-x", `${fromBox.left - toBox.left}px`);
    piece.style.setProperty("--strike-y", `${fromBox.top - toBox.top}px`);
    piece.classList.add("mating-blow");
  }
  const losingKing = winner === "w" ? "b" : "w";
  game.board().forEach((row, r) => row.forEach((p, f) => {
    if (p?.type === "k" && p.color === losingKing) {
      const sq = "abcdefgh"[f] + (8 - r);
      board.querySelector(`[data-square="${sq}"]`)?.classList.add("mate-king");
    }
  }));
  board.insertAdjacentHTML("beforeend", `<div class="mate-cinematic"><span>CHECKMATE</span><small>${winner === human && mode !== "two" ? "A brilliant finish" : "The final move"}</small></div>`);
  board.classList.add("mate-scene");
}
function humanMove(move) {
  tick(); if (over) return;
  if (bot?.coach) {
    const list = analyse(2), mine = list.find(x => x.m.from === move.from && x.m.to === move.to);
    const loss = list[0].s - mine.s;
    say(loss <= 20 ? "great" : loss <= 80 ? "ok" : loss <= 180 ? "inacc" : "mist", list[0].m.san);
  }
  play(move);
  if (mode === "online") conn?.send({ ...move, clock: clocks[human] });
}
function finish(winner, how) {
  if (over) return;
  over = true; busy = false; stop();
  const title = !winner ? "Draw" : mode === "two" ? `${winner === "w" ? "White" : "Black"} wins` : winner === human ? "You win" : "You lose";
  const score = !winner ? .5 : winner === human ? 1 : 0;
  say(!winner ? "draw" : score ? "lose" : "win");
  const p = me();
  if (p && mode === "online") p.online = (p.online || 0) + 1;
  if (p && mode !== "two") {
    p[score === 1 ? "wins" : score ? "draws" : "losses"]++;
    if (score === 1 && bot) p.completed[bot.id] = true;
    if (rated) {
      const k = minutes === 1 ? "bullet" : !minutes ? "daily" : minutes <= 5 ? "blitz" : "rapid";
      const theirs = mode === "online" ? opp.rating[k] : bot.elo;
      p.ratings[k] = Math.round(p.ratings[k] + 32 * (score - 1 / (1 + 10 ** ((theirs - p.ratings[k]) / 400))));
    }
    p.games.unshift({ result: title, opponent: bot?.name || opp.name, date: new Date().toLocaleDateString(), moves: Math.ceil(game.history().length / 2) });
    p.games = p.games.slice(0, 20); save();
    /* Chess Arena groups hook: tell groups.js about finished online games only */
    if (mode === "online" && p.id && typeof window.ChessArenaOnGameEnd === "function") { try { window.ChessArenaOnGameEnd({ result: !winner ? "draw" : score === 1 ? "win" : "loss", playerId: p.id, name: p.name, mode }); } catch (err) {} }
  }
  $("#gameStatus").textContent = `${title} ${how}`;
  $("#resultTitle").textContent = title; $("#resultMessage").textContent = how;
  $("#resultModal").classList.remove("off");
}

$(".game-sidebar").insertAdjacentHTML("afterbegin", `<div class="card off" id="reviewPanel"><h2>Game review</h2><div class="action-grid"><button id="revPrev">← Back</button><button id="revNext">Next →</button></div><p id="revNote"></p><div id="revList" class="coach-chat"></div></div>`);
$("#resultNewGame").insertAdjacentHTML("beforebegin", `<button class="cta" id="resultReview">Review game</button>`);
let rev = null;
function replay(n) {
  const g = new Chess();
  rev.moves.slice(0, n).forEach(m => g.move(m));
  return g;
}
function review() {
  const moves = game.history({ verbose: true });
  $("#resultModal").classList.add("off");
  if (!moves.length) return;
  rev = { moves, i: 0, notes: [] };
  $("#reviewPanel").classList.remove("off");
  $("#revList").innerHTML = "";
  goTo(0);
  const mine = rev, id = run;
  const next = n => {
    if (id !== run || mine !== rev || n >= moves.length) return;
    const move = moves[n];
    if (mode === "two" || move.color === human) {
      const shown = game;
      game = replay(n);
      const list = analyse(2);
      game = shown;
      const played = list.find(x => x.m.san === move.san), loss = list[0].s - played.s;
      const verdict = loss <= 20 ? "Great move" : loss <= 80 ? "Good move" : loss <= 180 ? "Inaccuracy" : "Mistake";
      const name = `${Math.floor(n / 2) + 1}${n % 2 ? "..." : "."} ${move.san}`;
      rev.notes[n] = `${name}: ${verdict}${loss > 20 ? `. Better was ${list[0].m.san}` : ""}`;
      if (loss > 80) $("#revList").insertAdjacentHTML("beforeend", `<button class="practice-choice" data-ply="${n + 1}">${rev.notes[n]}</button>`);
      if (rev.i === n + 1) goTo(rev.i);
    }
    setTimeout(() => next(n + 1), 20);
  };
  setTimeout(() => next(0), 20);
}
function goTo(i) {
  rev.i = Math.max(0, Math.min(rev.moves.length, i));
  game = replay(rev.i); sel = null; targets = []; render();
  const m = rev.moves[rev.i - 1];
  $("#revNote").textContent = !m ? "Start position. Press Next." : rev.notes[rev.i - 1] || (mode !== "two" && m.color !== human ? `Opponent played ${m.san}` : "Checking this move…");
}
$("#resultReview").onclick = review;
$("#revPrev").onclick = () => goTo(rev.i - 1);
$("#revNext").onclick = () => goTo(rev.i + 1);
$("#revList").onclick = e => { const b = e.target.closest("[data-ply]"); if (b) goTo(+b.dataset.ply); };

let promotion = null;
$("#board").onclick = e => {
  const sq = e.target.closest("[data-square]")?.dataset.square;
  if (!sq || over || busy || (mode === "online" && game.turn() !== human)) return;
  if (targets.includes(sq)) {
    const m = { from: sel, to: sq };
    if (game.get(sel).type === "p" && /[18]$/.test(sq)) { promotion = m; $("#promotionModal").classList.remove("off"); }
    else humanMove(m);
    return;
  }
  const p = game.get(sq), mine = p && p.color === game.turn();
  sel = mine ? sq : null;
  targets = mine ? game.moves({ square: sq, verbose: true }).map(m => m.to) : [];
  render();
};
$("#promotionOptions").onclick = e => {
  const piece = e.target.closest("[data-piece]")?.dataset.piece; if (!piece) return;
  $("#promotionModal").classList.add("off"); humanMove({ ...promotion, promotion: piece });
};
$("#undoBtn").onclick = () => {
  if (over || busy || mode === "online") return;
  if (rated) return alert("Undo is off in rated games.");
  game.undo(); if (mode === "bot" && game.turn() !== human) game.undo();
  sel = null; targets = []; render(); botTurn();
};
$("#hintBtn").onclick = () => {
  if (over || busy || mode === "online") return;
  if (rated) return alert("Hints are off in rated games.");
  const best = analyse(2)[0].m;
  sel = best.from; targets = [best.to]; render();
};
$("#flipBtn").onclick = () => { flipped = !flipped; render(); };
$("#restartBtn").onclick = () => { if (mode !== "online" && abandon()) start(); };
$("#resignBtn").onclick = () => { if (!over && confirm("Resign this game?")) { if (mode === "online") conn?.send({ resign: true }); finish(mode === "two" ? (game.turn() === "w" ? "b" : "w") : (human === "w" ? "b" : "w"), "by resignation"); render(); } };
$("#startGame").onclick = () => start();
$("#resultNewGame").onclick = () => {
  if (mode !== "online") return start();
  if (!conn?.open) { $("#resultModal").classList.add("off"); return show("play"); }
  wantMe = true; conn.send({ rematch: true }); $("#resultMessage").textContent = "Waiting for your opponent…"; rematch();
};
$("#resultHome").onclick = () => { $("#resultModal").classList.add("off"); show("home"); };
$("#opponentChoices").onclick = e => { const b = e.target.closest("[data-bot]"); if (b) { picked = b.dataset.bot; renderMenus(); } };
$("#challengeList").onclick = e => { const b = e.target.closest("[data-challenge]"); if (b) { picked = b.dataset.challenge; start(); } };
$$("[data-practice]").forEach(b => b.onclick = () => { if (picked === "two") picked = "dev"; start(b.dataset.practice); });
document.addEventListener("click", e => { const b = e.target.closest("[data-view],[data-open]"); if (b) show(b.dataset.view || b.dataset.open); });
$("#logo").onclick = () => show("home");
$("#theme").onchange = e => document.body.dataset.theme = e.target.value;

function openAuth(m) {
  authMode = m; const up = m === "signup";
  $("#authTitle").textContent = up ? "Create your account" : "Log in";
  $("#authSubmit").textContent = up ? "Create account" : "Log in";
  $("#switchAuth").textContent = up ? "Already have an account? Log in" : "Need an account? Sign up";
  $("#email").classList.toggle("off", !up);
  $("#authError").textContent = ""; $("#authModal").classList.remove("off");
}
$("#accountBtn").onclick = () => {
  if (!user) return openAuth("signup");
  if (confirm("Log out?") && abandon()) {
    user = ""; rated = false; localStorage.removeItem("ca_current_user");
    if (window.ChessArenaAccounts && typeof window.ChessArenaAccounts.logout === "function") {
      try { window.ChessArenaAccounts.logout(); } catch (e) {}
    }
    renderMenus();
    if (typeof window.ChessArenaAdminRefresh === "function") window.ChessArenaAdminRefresh();
  }
};
$("#closeAuth").onclick = () => $("#authModal").classList.add("off");
$("#switchAuth").onclick = () => openAuth(authMode === "signup" ? "login" : "signup");
$("#authForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("#username").value.trim(), key = name.toLowerCase(), error = t => $("#authError").textContent = t;
  if (!/^[\w-]{3,18}$/.test(name)) return error("Use 3–18 letters, numbers, _ or - for your username.");
  if (!window.ChessArenaAccounts || typeof window.ChessArenaAccounts.authenticate !== "function") {
    return error("The account service did not load. Reload the page and try again.");
  }
  let result;
  try {
    result = await window.ChessArenaAccounts.authenticate({
      mode: authMode,
      name,
      key,
      email: $("#emailAddress").value.trim(),
      password: $("#password").value
    });
  } catch (err) {
    return error("Could not reach the account service. Check your connection and try again.");
  }
  if (!result || result.error) return error(result?.error || "Could not log in. Try again.");

  if (typeof window.ChessArenaBeforeLogin === "function") {
    let denied;
    try { denied = await window.ChessArenaBeforeLogin({ mode: authMode, name, key, email: result.profile.email || "", profile: result.profile }); }
    catch (err) { return error("Could not check account status. Try again."); }
    if (denied) {
      try { await window.ChessArenaAccounts.logout(); } catch (err) {}
      return error(denied);
    }
  }

  profiles[key] = result.profile;
  save();
  user = key; localStorage.setItem("ca_current_user", key);
  $("#authModal").classList.add("off"); renderMenus();
  if (typeof window.ChessArenaAdminRefresh === "function") window.ChessArenaAdminRefresh();
};
const load = src => new Promise((ok, fail) => {
  const el = document.createElement("script");
  el.src = src; el.onload = ok; el.onerror = fail; document.head.append(el);
});
$("#startGame").insertAdjacentHTML("afterend", `<button class="ghost wide" id="hostBtn">Host a 1v1 with a QR code</button>`);
document.body.insertAdjacentHTML("beforeend", `<div class="modal off" id="qrModal"><div class="dialog"><h2>Scan to play</h2><div id="qr" style="background:#fff;padding:16px;align-self:center"></div><p id="qrLink" class="muted" style="word-break:break-all"></p><button class="ghost" id="qrCancel">Cancel</button></div></div>`);
let peer = null, conn = null;
function hangUp() { const old = peer; peer = conn = null; old?.destroy(); $("#qrModal").classList.add("off"); }
let opp = null, onlineMin = 5, wantMe = false, wantThem = false, nonce = "";
function rematch() {
  if (!wantMe || !wantThem) return;
  wantMe = wantThem = false; start(null, human === "w" ? "b" : "w");
}
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const bytes = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
const sha = async t => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const ALG = { name: "ECDSA", namedCurve: "P-256" }, SIGN = { name: "ECDSA", hash: "SHA-256" };
const idOf = async k => (await sha(k.x + k.y)).slice(0, 16);
async function identity() {
  const p = me(); if (!p || p.id) return;
  const k = await crypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
  p.pub = await crypto.subtle.exportKey("jwk", k.publicKey);
  p.priv = await crypto.subtle.exportKey("jwk", k.privateKey);
  p.id = await idOf(p.pub); save(); renderMenus();
}
function connect(c, color) {
  conn = c; opp = null; wantMe = wantThem = false;
  c.on("open", async () => {
    await identity();
    nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
    const p = me();
    c.send({ hello: { name: p?.name || "Guest", rating: p?.ratings, pub: p?.pub, nonce }, ...(color === "w" && { minutes: +$("#timeControl").value }) });
  });
  c.on("data", async d => {
    if (conn !== c) return;
    if (d.hello) {
      const h = d.hello;
      opp = { name: String(h.name).slice(0, 18), rating: h.rating, pub: h.pub };
      if (h.pub) opp.id = await idOf(h.pub);
      if (color === "b") onlineMin = +d.minutes || 0; else onlineMin = +$("#timeControl").value;
      const p = me();
      if (p) {
        const key = await crypto.subtle.importKey("jwk", p.priv, ALG, false, ["sign"]);
        c.send({ proof: hex(await crypto.subtle.sign(SIGN, key, new TextEncoder().encode(`${h.nonce}|${peer.id}|${c.peer}`))) });
      }
      $("#qrModal").classList.add("off"); start(null, color);
    } else if (d.proof && opp?.pub) {
      const key = await crypto.subtle.importKey("jwk", opp.pub, ALG, false, ["verify"]);
      opp.verified = await crypto.subtle.verify(SIGN, key, bytes(d.proof), new TextEncoder().encode(`${nonce}|${c.peer}|${peer.id}`));
      drawClocks();
    } else if (d.rematch) { wantThem = true; $("#resultMessage").textContent = "Opponent wants a rematch."; rematch(); }
    else if (over) return;
    else if (d.resign) { finish(human, "by resignation"); render(); }
    else if (d.flag) { finish(human, "on time"); render(); }
    else if (game.turn() !== human) { if (minutes) clocks[game.turn()] = d.clock; play(d); }
  });
  c.on("close", () => {
    if (conn !== c || over) return;
    over = true; stop(); render(); $("#gameStatus").textContent = "Opponent disconnected";
  });
}
async function online(hostId) {
  hangUp();
  try {
    if (!window.Peer) await load("https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js");
    if (!hostId && !window.QRCode) await load("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js");
  } catch { return alert("Could not load the online play libraries."); }
  const mine = peer = new Peer();
  mine.on("error", () => { if (peer === mine) { alert("Could not connect. Ask the host for a new code."); hangUp(); } });
  mine.on("open", id => {
    if (hostId) return connect(mine.connect(hostId, { reliable: true }), "b");
    const url = `${location.origin}${location.pathname}?join=${id}`;
    $("#qr").innerHTML = ""; new QRCode($("#qr"), { text: url, width: 220, height: 220 });
    $("#qrLink").textContent = url; $("#qrModal").classList.remove("off");
    mine.on("connection", c => { if (conn) c.close(); else connect(c, "w"); });
  });
}
$("#hostBtn").onclick = () => online();
$("#qrCancel").onclick = hangUp;
const ROLES = ["Verified", "Owner", "CEO", "COO", "CIO", "CTO", "Co-CEO", "Co-COO", "Lead Dev", "Admin"];
const ADMINS = [];
const ICONS = { Verified: "✔️", Owner: "👑" };
let grants = {};
function badgesOf(id) { return (grants[id] || []).filter(r => ROLES.includes(r)).map(r => `${ICONS[r] || "🏷️"} ${r}`); }

$("#timeControl").innerHTML = [[1, "Bullet 1 min"], [3, "Blitz 3 min"], [5, "Blitz 5 min"], [10, "Rapid 10 min"], [15, "Rapid 15 min"], [0, "Daily (no clock)"]].map(([v, t]) => `<option value="${v}" ${v === 5 ? "selected" : ""}>${t}</option>`).join("");
const timePresets = [...$$("[data-time-preset]")];
function syncTimePresets() {
  timePresets.forEach(button => {
    const selected = button.dataset.timePreset === $("#timeControl").value;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}
timePresets.forEach(button => button.onclick = () => {
  $("#timeControl").value = button.dataset.timePreset;
  syncTimePresets();
});
$("#timeControl").addEventListener("change", syncTimePresets);
syncTimePresets();
$("main").insertAdjacentHTML("beforeend", `<section class="view off" id="v-friends"><h1>Friends</h1><p class="view-intro">Connect with players by sharing your player ID or adding theirs.</p><div class="card friends-card"><p>Your player ID <b id="myId"></b></p><h2>Add a friend</h2><div class="row2"><input id="friendName" placeholder="Player name" aria-label="Player name"><input id="friendId" placeholder="Player ID" aria-label="Player ID"><button class="cta" id="friendAdd">Add friend</button></div><div id="friendList"></div></div></section>
<section class="view off" id="v-admin"><h1>Admin panel</h1><div class="card"><div class="row2"><input id="grantId" placeholder="Player ID"><button class="ghost" id="grantMe">Use my ID</button></div><div class="row2">${ROLES.map(r => `<label><input type="checkbox" value="${r}"> ${r}</label>`).join("")}</div><div class="row2"><button class="cta" id="grantSave">Save badges</button><button class="ghost" id="grantFile">Download badges.js</button></div><p class="muted">Upload badges.js next to index.html to publish.</p><div id="grantList"></div></div></section>`);
$("#nav").insertAdjacentHTML("beforeend", `<button data-view="friends">Friends</button><button data-view="admin" id="adminTab" class="off">Admin</button>`);
$("#resultHome").insertAdjacentHTML("beforebegin", `<button class="ghost" id="resultFriend">Add opponent as friend</button>`);

async function renderExtras() {
  const p = me(), isAdmin = false;
  $("#adminTab").classList.toggle("off", !isAdmin);
  if (!isAdmin) $("#v-admin").classList.add("off");
  $("#myId").textContent = p?.id || "log in to get one";
  $("#friendList").innerHTML = (p?.friends || []).map((f, i) => `<div class="row2 friend-row"><b>${esc(f.name)}</b><span>${badgesOf(f.id).join(" · ")}</span><small>${esc(f.id)}</small><button class="text-button" data-unfriend="${i}">Remove</button></div>`).join("") || `<p class="empty-state">No friends yet. Add a player by ID to get started.</p>`;
  $("#grantList").innerHTML = Object.entries(grants).map(([id, r]) => `<div class="row2"><button class="text-button" data-grant="${esc(id)}">${esc(id)}</button><span>${esc(r.join(", "))}</span></div>`).join("");
}
function addFriend(name, id) {
  const p = me(); if (!p) return alert("Log in first.");
  if (!name || !/^[0-9a-f]{16}$/.test(id) || id === p.id) return alert("Enter a name and a valid player ID.");
  p.friends = (p.friends || []).filter(f => f.id !== id).concat({ name, id }); save(); renderExtras();
}
$("#friendAdd").onclick = () => addFriend($("#friendName").value.trim(), $("#friendId").value.trim());
$("#friendList").onclick = e => { const i = e.target.dataset.unfriend; if (i !== undefined) { me().friends.splice(+i, 1); save(); renderExtras(); } };
$("#resultFriend").onclick = () => mode === "online" && opp?.verified ? addFriend(opp.name, opp.id) : alert("This works after a QR game with a logged-in player.");
const ticks = () => [...$$("#v-admin input[type=checkbox]")];
const fill = id => { $("#grantId").value = id; ticks().forEach(t => t.checked = !!grants[id]?.includes(t.value)); };
$("#grantId").oninput = e => { const id = e.target.value.trim(); ticks().forEach(t => t.checked = !!grants[id]?.includes(t.value)); };
$("#grantMe").onclick = () => fill(me().id);
$("#grantList").onclick = e => { if (e.target.dataset.grant) fill(e.target.dataset.grant); };
document.addEventListener("click", e => { if (e.target.closest("[data-view],#accountBtn,#logo")) identity().then(renderExtras); });
$("#authForm").addEventListener("submit", () => setTimeout(() => identity().then(renderExtras), 500));
Promise.resolve().then(identity).then(renderExtras);
renderMenus();
const join = new URLSearchParams(location.search).get("join");
if (join) { history.replaceState(null, "", location.pathname); online(join); }

window.ChessArena = Object.assign(window.ChessArena || {}, {
  version: 2,
  state: () => ({ user, profile: me(), grants, admins: ADMINS, roles: ROLES, icons: ICONS }),
  setGrants: next => { grants = next || {}; renderMenus(); renderExtras(); },
  refresh: () => { renderMenus(); renderExtras(); },
  signOut: () => {
    user = ""; rated = false;
    try { localStorage.removeItem("ca_current_user"); } catch (e) {}
    renderMenus();
  },
  ensureId: identity
});
})();
