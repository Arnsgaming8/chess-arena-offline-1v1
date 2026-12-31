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
let sel = null, targets = [], over = true, rated = false, busy = false, run = 0, botSeq = 0;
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
  if (name === "play" && ROSTER.some(b => b.id === picked && b.coach)) picked = "dev";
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
  const ladder = [...ROSTER].sort((a, b) => a.elo - b.elo);
  const avatar = p
    ? `<span class="account-avatar" aria-hidden="true">${esc(p.name.trim().charAt(0).toUpperCase() || "P")}</span>`
    : `<span class="account-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg></span>`;
  $("#accountBtn").innerHTML = `${avatar}<span class="account-copy"><strong>${p ? esc(p.name) : "Guest player"}</strong><small>${p ? "Log out" : "Log in / Sign up"}</small></span>`;
  $("#accountBtn").setAttribute("aria-label", p ? `Profile for ${p.name}. Log out` : "Log in or sign up");
  $("#playerSummary").innerHTML = p
    ? `<b>${esc(p.name)}</b><br><small>${p.wins} wins, ${p.losses} losses, ${p.draws} draws</small>`
    : "<p>Playing as a guest. Sign up to save ratings.</p>";
  if (p) $("#playerSummary").innerHTML += `<div class="mini-ratings">${BADGES.map(([icon, name, earned]) => `<span style="opacity:${earned(p) ? 1 : .35}">${earned(p) ? icon : "🔒"} ${name}</span>`).join("")}</div>`;
  $("#recentGames").innerHTML = p?.games.length
    ? p.games.slice(0, 6).map(g => `<div class="recent-row"><b>${esc(g.result)}</b><span>${esc(g.opponent)}</span><small>${esc(g.date)}</small></div>`).join("")
    : "No completed games yet.";
  $("#ratingTiles").innerHTML = ["bullet", "blitz", "rapid", "daily"].map(k => `<div class="tile"><small>${k}</small><br><strong>${p ? p.ratings[k] : "—"}</strong></div>`).join("");
  $("#challengeList").innerHTML = ladder.map(b => `<div class="challenge-card"><div class="bot-icon">${b.av}</div><div class="challenge-copy"><b>${b.name}</b><small>${b.role} · ~${b.elo} Elo</small><p>${p?.completed[b.id] ? "Completed ✓" : "Win to complete."}</p></div><button class="cta" data-challenge="${b.id}">Challenge</button></div>`).join("");
  const coachCards = $("#coachCards");
  if (coachCards) coachCards.innerHTML = ROSTER.filter(b => b.coach).sort((a, b) => a.elo - b.elo).map(b => `<article class="coach-card"><div class="coach-card-top"><div class="coach-avatar" role="img" aria-label="${esc(b.name)}">${b.av}</div><div class="coach-card-name"><h2>${esc(b.name)}</h2><p>${esc(b.role)} · ~${b.elo} Elo</p></div></div><p class="coach-focus">${esc(b.focus || "Play a game and learn from move-by-move feedback.")}</p><button class="cta" data-coach="${esc(b.id)}">Start a lesson game</button></article>`).join("");
  const completed = p ? ladder.filter(b => p.completed[b.id]).length : 0;
  const total = ROSTER.length;
  const percent = total ? Math.round(completed / total * 100) : 0;
  $("#challengeSummary").innerHTML = `<div class="challenge-progress-copy"><strong>${completed} / ${total} completed</strong><small>${p ? "Bot challenge progress" : "Log in to save progress"}</small></div><div class="challenge-progress-track" role="progressbar" aria-label="Bot challenges completed" aria-valuemin="0" aria-valuemax="${total || 1}" aria-valuenow="${completed}"><span class="challenge-progress-fill" style="width:${percent}%"></span></div>`;
  const players = ladder.filter(b => !b.coach);
  $("#opponentChoices").innerHTML = [...players, { id: "two", name: "Two players", role: "Same device", av: "👥" }]
    .map(b => `<button class="opponent ${picked === b.id ? "selected" : ""}" data-bot="${b.id}"><span>${b.av}</span><b>${b.name}</b><small>${b.role}</small><em>${b.elo ? "~" + b.elo : ""}</em></button>`).join("");
}

function start(kind, color) {
  stop(); run++; botSeq++;
  game = new Chess(); over = false; busy = false; sel = null; targets = [];
  mode = color ? "online" : picked === "two" && !kind ? "two" : "bot";
  bot = mode !== "bot" ? null : ROSTER.find(b => b.id === (kind === "review" ? "jasmin" : picked)) || ROSTER[0];
  const c = $("#playColor").value;
  human = color ? color : mode === "two" ? "w" : c === "r" ? pick(["w", "b"]) : c;
  flipped = human === "b";
  minutes = color ? onlineMin : kind ? 0 : +$("#timeControl").value;
  clocks = { w: minutes * 60, b: minutes * 60 };
  rated = !kind && !!me() && (mode === "bot" || (mode === "online" && !!opp?.rating));
  $("#coachPanel").classList.toggle("off", !bot);
  $("#coachPanel h2").textContent = bot?.coach ? `${bot.name} · Coach` : "Opponent chat";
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
  const detail = c => mode === "bot" && c !== human ? `AI · ~${bot.elo} Elo` : mode === "online" && c !== human ? "Online player" : mode === "two" ? "Local player" : "Player";
  $("#topPlayer small").textContent = detail(top); $("#bottomPlayer small").textContent = detail(bottom);
}
function pieceImage(type, color, faceTop = false) {
  const piece = `${color}${type}`;
  const src = `https://images.chesscomfiles.com/chess-themes/pieces/neo/300/${piece}.png`;
  return `<img class="piece ${color === "w" ? "white-piece" : "black-piece"}${faceTop ? " face-top" : ""}" src="${src}" alt="" aria-hidden="true" draggable="false" decoding="async">`;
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

function render(playedMove = null) {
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
    // Same-device two-player games: each side's pieces face the player sitting on that side.
    const faceTop = mode === "two" && p && p.color === (flipped ? "w" : "b");
    if (p) el.innerHTML = pieceImage(p.type, p.color, faceTop);
    board.append(el);
  }
  animatePieceMove(playedMove);
  const h = game.history();
  $("#moveList").innerHTML = h.map((m, i) => i % 2 ? "" : `<li>${m} <span class="black-san">${h[i + 1] || ""}</span></li>`).join("");
  if (!over) $("#gameStatus").textContent = `${game.turn() === "w" ? "White" : "Black"} to move${game.in_check() ? ", check!" : ""}`;
  drawClocks();
}
function animatePieceMove(move) {
  if (!move || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const animate = (from, to) => {
    const fromSquare = $(`#board [data-square="${from}"]`);
    const toSquare = $(`#board [data-square="${to}"]`);
    const piece = toSquare?.querySelector(".piece");
    if (!fromSquare || !toSquare || !piece || typeof piece.animate !== "function") return;
    const start = fromSquare.getBoundingClientRect(), end = toSquare.getBoundingClientRect();
    // Use the individual translate property: the separate rotate on .face-top pieces does not rotate this offset.
    piece.animate([
      { translate: `${start.left - end.left}px ${start.top - end.top}px` },
      { translate: "0px 0px" }
    ], { duration: 180, easing: "cubic-bezier(.2,.75,.25,1)" });
  };
  animate(move.from, move.to);
  if (move.flags?.includes("k")) animate(`h${move.color === "w" ? 1 : 8}`, `f${move.color === "w" ? 1 : 8}`);
  if (move.flags?.includes("q")) animate(`a${move.color === "w" ? 1 : 8}`, `d${move.color === "w" ? 1 : 8}`);
}
function say(key, best = "") {
  const line = bot?.L[key]; if (!line) return;
  const p = document.createElement("p");
  p.textContent = `${bot.av} ${pick(line).replace("{best}", best)}`;
  $("#coachChat").append(p); $("#coachChat").scrollTop = 1e6;
}
function coachNote(text, label = "Coach tip") {
  if (!bot?.coach || !text) return;
  const p = document.createElement("p");
  p.className = "coach-tip";
  p.textContent = `${bot.av} ${label}: ${text}`;
  $("#coachChat").append(p); $("#coachChat").scrollTop = 1e6;
}
function explainCoachMove(move) {
  if (!move) return "Before moving, scan for checks, captures, and threats.";
  if (move.san.startsWith("O-O")) return "Castling tucks your king away and brings a rook into the game.";
  if (move.san.includes("+")) return "A check is forcing: your opponent must answer the king threat first.";
  if (move.captured) return "You win material. Before capturing, check whether your piece can be recaptured.";
  if (move.piece === "p" && ["e4", "d4", "e5", "d5"].includes(move.to)) return "A center pawn claims space and opens lines for your other pieces.";
  if (move.piece === "n" || move.piece === "b") return "Developing a minor piece helps control the center and prepares your other pieces.";
  if (move.piece === "k") return "Check whether your king is safe before moving it into the open.";
  return "Look at your opponent's next check, capture, and threat before you choose.";
}

const VALUE = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
const MATE = 100000;
const moveKey = m => `${m.from}${m.to}${m.promotion || ""}`;
const positionKey = () => game.fen().split(" ").slice(0, 4).join(" ");
function evaluate() {
  const board = game.board();
  let white = 0, black = 0, phase = 0;
  const pawns = { w: Array(8).fill(0), b: Array(8).fill(0) };
  const bishops = { w: 0, b: 0 };
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = board[r][f];
    if (!p) continue;
    if (p.type === "p") pawns[p.color][f]++;
    if (p.type === "q") phase += 4;
    else if (p.type === "r") phase += 2;
    else if (p.type === "b" || p.type === "n") {
      phase++;
      if (p.type === "b") bishops[p.color]++;
    }
  }
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = board[r][f];
    if (!p) continue;
    const side = p.color === "w" ? 1 : -1;
    const rank = p.color === "w" ? 7 - r : r;
    const center = 7 - Math.abs(2 * f - 7) - Math.abs(2 * r - 7);
    let positional = 0;
    if (p.type === "p") {
      positional = rank * 7 + center * 2;
      const files = pawns[p.color];
      if (!files[f - 1] && !files[f + 1]) positional -= 12;
      if (files[f] > 1) positional -= (files[f] - 1) * 12;
      const enemy = pawns[p.color === "w" ? "b" : "w"];
      if (!enemy[f] && !enemy[f - 1] && !enemy[f + 1]) positional += rank * rank * 2;
    } else if (p.type === "n") positional = center * 7;
    else if (p.type === "b") positional = center * 4;
    else if (p.type === "r") positional = rank === 6 ? 18 : 0;
    else if (p.type === "q") positional = center * 2;
    else if (p.type === "k") positional = phase <= 10 ? center * 6 : -center * 5 - rank * 2;
    if (p.type === "b" && bishops[p.color] > 1) positional += 14;
    if (side > 0) white += VALUE[p.type] + positional;
    else black += VALUE[p.type] + positional;
  }
  return (game.turn() === "w" ? white - black : black - white);
}
function orderMoves(moves, ttMove, killers, ply) {
  const killersAtPly = killers[ply] || [];
  return moves.sort((a, b) => {
    const score = m => {
      const key = moveKey(m);
      if (key === ttMove) return 1000000;
      const capture = m.captured ? 10000 + VALUE[m.captured] * 10 - VALUE[m.piece] : 0;
      const promotion = m.promotion ? 8000 + VALUE[m.promotion] : 0;
      const killer = killersAtPly.indexOf(key);
      return capture + promotion + (killer < 0 ? 0 : 2000 - killer);
    };
    return score(b) - score(a);
  });
}
function quiescence(alpha, beta, ctx, ply, left) {
  if (++ctx.nodes > ctx.maxNodes) { ctx.exhausted = true; return evaluate(); }
  if (game.in_draw()) return 0;
  const checked = game.in_check();
  const stand = evaluate();
  if (!checked) {
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
  }
  if (left <= 0) return checked && !game.moves().length ? -MATE + ply : stand;
  let moves = game.moves({ verbose: true });
  if (!checked) moves = moves.filter(m => m.captured || m.promotion);
  moves = orderMoves(moves, null, ctx.killers, ply);
  if (checked && !moves.length) return -MATE + ply;
  for (const m of moves) {
    game.move(m);
    const score = -quiescence(-beta, -alpha, ctx, ply + 1, left - 1);
    game.undo();
    if (ctx.exhausted) return score;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}
function search(depth, alpha, beta, ctx, ply) {
  if (++ctx.nodes > ctx.maxNodes) { ctx.exhausted = true; return evaluate(); }
  if (game.in_draw()) return 0;
  if (depth <= 0) return quiescence(alpha, beta, ctx, ply, 5);
  const key = positionKey(), cached = ctx.table.get(key), startAlpha = alpha, startBeta = beta;
  if (cached && cached.depth >= depth) {
    if (cached.bound === "exact") return cached.score;
    if (cached.bound === "lower") alpha = Math.max(alpha, cached.score);
    else beta = Math.min(beta, cached.score);
    if (alpha >= beta) return cached.score;
  }
  let moves = game.moves({ verbose: true });
  if (!moves.length) return game.in_check() ? -MATE + ply : 0;
  moves = orderMoves(moves, cached?.move, ctx.killers, ply);
  let best = -Infinity, bestMove = null;
  for (const m of moves) {
    game.move(m);
    const score = -search(depth - 1, -beta, -alpha, ctx, ply + 1);
    game.undo();
    if (ctx.exhausted) return score;
    if (score > best) { best = score; bestMove = moveKey(m); }
    if (score > alpha) alpha = score;
    if (alpha >= beta) {
      if (!m.captured && !m.promotion) {
        const list = ctx.killers[ply] || (ctx.killers[ply] = []);
        const k = moveKey(m);
        if (!list.includes(k)) list.unshift(k);
        if (list.length > 2) list.pop();
      }
      break;
    }
  }
  const bound = best <= startAlpha ? "upper" : best >= startBeta ? "lower" : "exact";
  ctx.table.set(key, { depth, score: best, move: bestMove, bound });
  return best;
}
function analyse(depth, maxNodes = 24000) {
  const roots = game.moves({ verbose: true });
  if (!roots.length) return [];
  let scored = roots.map(m => {
    game.move(m); const score = -evaluate(); game.undo();
    return { m, s: score };
  }).sort((a, b) => b.s - a.s);
  const table = new Map();
  for (let d = 1; d <= depth; d++) {
    const ctx = { nodes: 0, maxNodes, exhausted: false, table, killers: [] };
    const next = [];
    for (const item of scored) {
      game.move(item.m);
      const score = -search(d - 1, -Infinity, Infinity, ctx, 1);
      game.undo();
      if (ctx.exhausted) break;
      next.push({ m: item.m, s: score });
    }
    if (ctx.exhausted || next.length !== roots.length) break;
    scored = next.sort((a, b) => b.s - a.s);
  }
  return scored;
}
/* ---------- Stockfish move calculation for the opponent (Stockfish 19 Lite WASM, bundled with the site) ---------- */
const STOCKFISH_SRC = "stockfish-19-lite-single.js";
const Stockfish = (() => {
  const MATE_SCORE = 100000;
  const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
  let worker = null, readyPromise = null, active = null, abortActive = null, queue = Promise.resolve(), unavailable = false, failures = 0;

  function stopWorker() {
    const w = worker;
    worker = null; readyPromise = null; active = null; abortActive = null;
    if (w) { try { w.terminate(); } catch (e) {} }
  }
  function start() {
    if (readyPromise) return readyPromise;
    if (unavailable) { const p = Promise.reject(new Error("Stockfish unavailable")); p.catch(() => {}); return p; }
    let w;
    try { w = new Worker(STOCKFISH_SRC); }
    catch (e) { unavailable = true; const p = Promise.reject(e); p.catch(() => {}); return p; }
    worker = w;
    readyPromise = new Promise((resolve, reject) => {
      let phase = 0, ready = false;
      const timer = setTimeout(() => {
        if (ready || worker !== w) return;
        ready = true; unavailable = true; stopWorker();
        reject(new Error("Stockfish start timeout"));
      }, 8000);
      w.onmessage = ev => {
        if (worker !== w) return;
        const line = typeof ev.data === "string" ? ev.data : String(ev.data || "");
        if (phase < 2) {
          if (line === "uciok") { phase = 1; w.postMessage("isready"); }
          else if (line === "readyok" && phase === 1) { phase = 2; ready = true; clearTimeout(timer); resolve(w); }
          return;
        }
        if (active) active(line);
      };
      // A load error stops start for good. A crash or timeout after a search started only counts as a failure:
      // after two failures the engine is turned off for this page load, so a broken engine cannot stall every move.
      w.onerror = () => {
        if (worker !== w) return;
        const abort = abortActive;
        ready = true;
        if (phase < 2 || ++failures >= 2) unavailable = true;
        stopWorker();
        reject(new Error(phase < 2 ? "Stockfish failed to load" : "Stockfish stopped"));
        if (abort) abort();
      };
      w.postMessage("uci");
    });
    readyPromise.catch(() => {});
    return readyPromise;
  }
  function search(fen, { depth, nodes, multipv, timeout, skill = 20, cancel = null }) {
    const job = queue.then(async () => {
      const w = await start();
      return new Promise((resolve, reject) => {
        const entries = new Map();
        let settled = false, cancelled = false;
        const abort = () => finish(new Error("Stockfish stopped"));
        const finish = (err, result) => {
          if (settled) return;
          settled = true; clearTimeout(timer);
          if (abortActive === abort) abortActive = null;
          if (active === onLine) active = null;
          if (err) reject(err); else resolve(result);
        };
        const onLine = line => {
          if (line.startsWith("bestmove")) {
            if (!cancelled) failures = 0;
            finish(null, { lines: [...entries.values()].sort((a, b) => b.score - a.score) });
            return;
          }
          // The game moved on (restart, new game, undo): stop the search so the next game does not wait for it.
          if (cancel && !cancelled && cancel()) { cancelled = true; try { w.postMessage("stop"); } catch (e) {} return; }
          if (!line.startsWith("info ") || !line.includes(" multipv ") || !line.includes(" pv ")) return;
          if (line.includes(" lowerbound") || line.includes(" upperbound")) return;
          const mpM = line.match(/ multipv (\d+)/), scoreM = line.match(/ score (cp|mate) (-?\d+)/), pvM = line.match(/ pv (\S+)/);
          if (!mpM || !scoreM || !pvM || !UCI_MOVE.test(pvM[1])) return;
          const raw = +scoreM[2], mates = scoreM[1] === "mate";
          entries.set(+mpM[1], { uci: pvM[1], score: mates ? (raw > 0 ? MATE_SCORE - raw * 100 : -MATE_SCORE - raw * 100) : raw });
        };
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true; active = null; abortActive = null;
          if (worker === w) { stopWorker(); if (++failures >= 2) unavailable = true; }
          reject(new Error("Stockfish timeout"));
        }, timeout);
        active = onLine;
        abortActive = abort;
        const skillLevel = Math.max(0, Math.min(20, Math.round(Number(skill) || 0)));
        w.postMessage("setoption name Skill Level value " + skillLevel);
        w.postMessage("setoption name MultiPV value " + multipv);
        w.postMessage("position fen " + fen);
        w.postMessage("go depth " + depth + " nodes " + nodes);
      });
    });
    queue = job.catch(() => {});
    return job;
  }
  function legalMove(fen, uci) {
    if (!UCI_MOVE.test(uci || "")) return null;
    try {
      const g = new Chess(fen), from = uci.slice(0, 2), to = uci.slice(2, 4), promotion = uci.slice(4, 5) || undefined;
      return g.moves({ verbose: true }).find(m => m.from === from && m.to === to && (m.promotion || undefined) === promotion) || null;
    } catch (e) { return null; }
  }
  async function lines(fen, options) {
    const res = await search(fen, options);
    return res.lines.map(x => ({ ...x, move: legalMove(fen, x.uci) })).filter(x => x.move);
  }
  return { lines };
})();
// bot.js settings (depth 1-5, nodes, margin in centipawns, skill) mapped to a Stockfish search: depth and nodes are
// scaled up for Stockfish's stronger play, MultiPV asks for enough candidate moves to apply the margin, and
// Skill Level makes coach games weaker or stronger to match the chosen coach (non-coach bots use 20 = full).
function botSearchOptions(b) {
  return {
    depth: Math.max(2, Math.min(16, Math.round((b.depth || 1) * 2.5))),
    nodes: Math.max(4000, Math.min(400000, (b.nodes || 24000) * 6)),
    multipv: Math.min(10, Math.max(6, Math.ceil((b.margin || 0) / 30) + 2)),
    skill: Math.max(0, Math.min(20, Math.round(typeof b.skill === "number" ? b.skill : 20))),
    timeout: 8000
  };
}
async function botPick(fen, b, id, seq = botSeq) {
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;
  if (Math.random() < b.blunder) return pick(moves);
  try {
    const lines = await Stockfish.lines(fen, { ...botSearchOptions(b), cancel: () => id !== run || seq !== botSeq || over });
    if (lines.length) {
      const best = lines[0].score;
      const allowed = lines.filter(x => x.score >= best - b.margin);
      return pick(allowed.length ? allowed : lines).move;
    }
  } catch (e) { /* fall back to the built-in engine */ }
  // Stockfish is unavailable or failed: use a shallow, capped search so the fallback cannot freeze the board.
  const depth = Math.max(1, Math.min(2, b.depth)), list = analyse(depth, 1500);
  if (!list.length) return null;
  const candidates = list.filter(x => x.s >= list[0].s - b.margin);
  return pick(candidates.length ? candidates : list.slice(0, 1)).m;
}
function botTurn() {
  if (over || mode !== "bot" || game.turn() === human) return;
  busy = true; const id = run, seq = ++botSeq, b = bot, fen = game.fen();
  setTimeout(async () => {
    if (id !== run || seq !== botSeq || over) return;
    let choice = null;
    try { choice = await botPick(fen, b, id, seq); } catch (e) { choice = null; }
    if (id !== run || seq !== botSeq || over) return;
    if (game.fen() !== fen || game.turn() === human) { if (seq === botSeq) busy = false; return; }
    if (!choice) {
      const legal = game.moves({ verbose: true });
      choice = legal.length ? pick(legal) : null;
    }
    if (!choice) { busy = false; return; }
    tick(); if (over || id !== run || seq !== botSeq) return;
    busy = false; play(choice);
  }, 100);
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
  render(done); botTurn();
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
function coachFeedback(move, beforeFen, id) {
  if (!bot?.coach || over || id !== run) return;
  const shown = game;
  try {
    // Judge the move on a snapshot of the position before it was played. The small budget keeps this quick.
    game = new Chess(beforeFen);
    const list = analyse(2, 1500), best = list[0], mine = list.find(x => x.m.from === move.from && x.m.to === move.to && (x.m.promotion || "") === (move.promotion || ""));
    if (!best || !mine) return;
    const loss = Math.max(0, best.s - mine.s);
    say(loss <= 20 ? "great" : loss <= 80 ? "ok" : loss <= 180 ? "inacc" : "mist", best.m.san);
    const explanationMove = loss > 20 ? best.m : mine.m;
    const lead = loss > 20 ? `A stronger move was ${best.m.san}. ` : `Why ${mine.m.san} works: `;
    coachNote(lead + explainCoachMove(explanationMove));
  } finally { game = shown; }
}
function humanMove(move) {
  tick(); if (over) return;
  const id = run, beforeFen = game.fen(), reviewCoach = !!bot?.coach;
  // Apply the player's move first so coach feedback can never hold up the board.
  play(move);
  if (mode === "online") conn?.send({ ...move, clock: clocks[human] });
  // Skip feedback after a checkmate: over becomes true only after the mate cutscene finishes.
  if (reviewCoach && id === run && !over && !game.in_checkmate()) {
    // Let the bot start thinking first; the feedback then runs on the saved position.
    setTimeout(() => { try { coachFeedback(move, beforeFen, id); } catch (e) {} }, 150);
  }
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
  if (mode === "online") conn?.send({ ended: true });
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
      const list = analyse(2, 1500);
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
function clearStaleBotWait() {
  // In a bot or coach game the player's turn must always accept a move, even if a bot wait was left behind.
  if (mode === "bot" && !over && game.turn() === human && busy) { busy = false; botSeq++; }
}
$("#board").onclick = e => {
  const sq = e.target.closest("[data-square]")?.dataset.square;
  if (!sq || over || (mode === "online" && game.turn() !== human)) return;
  clearStaleBotWait();
  if (busy) return;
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
  clearStaleBotWait();
  if (over || busy || mode === "online") return;
  if (rated) return alert("Undo is off in rated games.");
  game.undo(); if (mode === "bot" && game.turn() !== human) game.undo();
  sel = null; targets = []; render(); botTurn();
};
$("#hintBtn").onclick = () => {
  clearStaleBotWait();
  if (over || busy || mode === "online") return;
  if (rated) return alert("Hints are off in rated games.");
  const best = analyse(2, 1500)[0]?.m;
  if (!best) return;
  if (bot?.coach) { say("hint", best.san); coachNote(explainCoachMove(best), "Hint"); }
  sel = best.from; targets = [best.to]; render();
};
$("#flipBtn").onclick = () => { flipped = !flipped; render(); };
$("#restartBtn").onclick = () => { if (mode !== "online" && abandon()) start(); };
$("#resignBtn").onclick = () => { if (!over && confirm("Resign this game?")) { if (mode === "online") conn?.send({ resign: true }); finish(mode === "two" ? (game.turn() === "w" ? "b" : "w") : (human === "w" ? "b" : "w"), "by resignation"); render(); } };
$("#startGame").onclick = () => start();
$("#resultNewGame").onclick = () => {
  if (mode !== "online") return start();
  if (!conn?.isOpen) { $("#resultModal").classList.add("off"); return show("play"); }
  wantMe = true; conn.send({ rematch: true }); $("#resultMessage").textContent = "Waiting for your opponent…"; rematch();
};
$("#resultHome").onclick = () => { $("#resultModal").classList.add("off"); show("home"); };
$("#opponentChoices").onclick = e => { const b = e.target.closest("[data-bot]"); if (b) { picked = b.dataset.bot; renderMenus(); } };
$("#challengeList").onclick = e => { const b = e.target.closest("[data-challenge]"); if (b) { picked = b.dataset.challenge; start(); } };
$("#coachCards")?.addEventListener("click", e => { const b = e.target.closest("[data-coach]"); if (b) { picked = b.dataset.coach; start("coach"); } });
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
$("#startGame").insertAdjacentHTML("afterend", '<button class="cta wide" id="findOpponentBtn">Find an online opponent</button><button class="ghost wide" id="hostBtn">Create a private invite</button>');
document.body.insertAdjacentHTML("beforeend", '<div class="modal off" id="qrModal"><div class="dialog"><h2>Find a match</h2><div id="qr" style="background:#fff;padding:16px;align-self:center"></div><p id="qrLink" class="muted" style="word-break:break-all"></p><button class="ghost" id="qrCancel">Cancel</button></div></div>');
let peer = null, conn = null;
function hangUp() {
  const old = peer;
  peer = conn = null;
  if (old?.socket?.readyState === WebSocket.OPEN) {
    try { old.socket.send(JSON.stringify({ type: "cancel" })); } catch {}
  }
  old?.socket?.close();
  $("#qrModal").classList.add("off");
}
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
function relayConnection(socket) {
  const listeners = new Map();
  const c = {
    peer: "",
    on(event, callback) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(callback);
      if (event === "open" && c.isOpen) queueMicrotask(callback);
      return c;
    },
    emit(event, value) {
      for (const callback of listeners.get(event) || []) callback(value);
    },
    send(value) {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "relay", data: value }));
    },
    get isOpen() { return socket.readyState === WebSocket.OPEN; },
  };
  return c;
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
    } else if (d.moveRejected) {
      if (d.fen) { game.load(d.fen); sel = null; targets = []; render(); }
      $("#gameStatus").textContent = d.reason || "The server rejected that move.";
    } else if (d.rematch) { wantThem = true; $("#resultMessage").textContent = "Opponent wants a rematch."; rematch(); }
    else if (over) return;
    else if (d.resign) { finish(human, "by resignation"); render(); }
    else if (d.flag) { finish(human, "on time"); render(); }
    else if (game.turn() !== human) { if (minutes) clocks[game.turn()] = d.clock; play(d); }
  });
  c.on("close", () => {
    if (conn !== c || over) return;
    if (!opp) { over = true; stop(); hangUp(); return; }
    finish(human, "by disconnect"); render(); hangUp();
  });
}
async function online(hostId, matchmaking = false) {
  hangUp();
  try {
    if (!hostId && !matchmaking && !window.QRCode) await load("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js");
  } catch { return alert("Could not load the QR code library."); }
  if (!window.CHESS_ARENA_BACKEND) {
    return alert("Set your Cloudflare Worker URL as window.CHESS_ARENA_BACKEND before playing online.");
  }
  const healthUrl = new URL(window.CHESS_ARENA_BACKEND);
  healthUrl.protocol = healthUrl.protocol === "wss:" ? "https:" : healthUrl.protocol === "ws:" ? "http:" : healthUrl.protocol;
  healthUrl.pathname = "/health";
  healthUrl.search = "";
  try {
    const response = await fetch(healthUrl, { cache: "no-store" });
    if (response.ok) {
      const health = await response.json();
      if (health.gameLobbyBound === false) {
        return alert("Cloudflare is missing the GAME_LOBBY Durable Object binding. Add it to this Worker, then deploy.");
      }
    }
  } catch {}
  const backendUrl = new URL(window.CHESS_ARENA_BACKEND);
  backendUrl.protocol = backendUrl.protocol === "https:" || backendUrl.protocol === "wss:" ? "wss:" : "ws:";
  backendUrl.pathname = "/ws";
  backendUrl.search = "";
  const socket = new WebSocket(backendUrl);
  const mine = peer = { id: "", socket };
  const c = relayConnection(socket);
  socket.addEventListener("open", () => {
    if (peer !== mine) return;
    if (hostId) {
      $("#qrModal h2").textContent = "Joining game";
      $("#qr").innerHTML = "";
      $("#qrLink").textContent = "Connecting to the private invite…";
      $("#qrModal").classList.remove("off");
      socket.send(JSON.stringify({ type: "join", room: hostId }));
    } else if (matchmaking) {
      $("#qrModal h2").textContent = "Finding an opponent";
      $("#qr").innerHTML = "";
      $("#qrLink").textContent = "Searching for a " + $("#timeControl").selectedOptions[0].textContent + " game…";
      $("#qrModal").classList.remove("off");
      socket.send(JSON.stringify({ type: "matchmake", minutes: +$("#timeControl").value }));
    } else {
      socket.send(JSON.stringify({ type: "host" }));
    }
  });
  socket.addEventListener("message", event => {
    if (peer !== mine) return;
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === "hosted") {
      mine.id = message.playerId;
      const invite = new URL(location.href);
      invite.search = "";
      invite.searchParams.set("join", message.room);
      invite.hash = "";
      $("#qrModal h2").textContent = "Scan to play";
      $("#qr").innerHTML = "";
      new QRCode($("#qr"), { text: invite.href, width: 220, height: 220 });
      $("#qrLink").textContent = invite.href;
      $("#qrModal").classList.remove("off");
    } else if (message.type === "ready") {
      mine.id = message.playerId;
      c.peer = message.opponentId;
      connect(c, message.color);
      c.emit("open");
    } else if (message.type === "data") {
      c.emit("data", message.data);
    } else if (message.type === "error") {
      alert(message.message || "Could not connect to that game.");
      hangUp();
    }
  });
  socket.addEventListener("close", () => c.emit("close"));
  socket.addEventListener("error", () => {
    if (peer !== mine) return;
    alert("Could not connect to the Cloudflare Worker. Confirm it is deployed and its GAME_LOBBY binding is set.");
    hangUp();
  });
}
$("#findOpponentBtn").onclick = () => online(null, true);
$("#hostBtn").onclick = () => online();
$("#qrCancel").onclick = hangUp;
const ROLES = ["Verified", "Owner", "CEO", "COO", "CIO", "CTO", "Co-CEO", "Co-COO", "Lead Dev", "Admin"];
const ADMINS = [];
const ICONS = { Verified: "✔️", Owner: "👑" };
let grants = {};
function badgesOf(id) { return (grants[id] || []).filter(r => ROLES.includes(r)).map(r => `${ICONS[r] || "🏷️"} ${r}`); }

$("#timeControl").innerHTML = [[1, "Bullet · 1 min"], [3, "Blitz · 3 min"], [5, "Blitz · 5 min"], [7, "Blitz · 7 min"], [10, "Rapid · 10 min"], [15, "Rapid · 15 min"], [20, "Rapid · 20 min"], [0, "Untimed"]].map(([v, t]) => `<option value="${v}" ${v === 5 ? "selected" : ""}>${t}</option>`).join("");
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
$("#resultFriend").onclick = () => mode === "online" && opp?.verified ? addFriend(opp.name, opp.id) : alert("This works after an online game with a logged-in player.");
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
