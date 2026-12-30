/*! Chess Arena — Offline 1v1 add-on (source). Build with scripts/build.mjs. */
(function () {
  "use strict";

  if (window.__chessArenaOffline1v1) return;
  window.__chessArenaOffline1v1 = true;

  var OTHER = { w: "b", b: "w" };
  var COLOR_NAME = { w: "White", b: "Black" };
  var PIECE_GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟︎" };
  var PIECE_NAME = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
  var CODE_RE = /^CA1:([OA]):([A-Za-z0-9_-]+)$/;
  var FILES = "abcdefgh";

  var state = {
    phase: "idle",            // idle | connecting | host-offer | guest-answer | playing | ended
    role: null,               // host | guest
    hostColor: "w",
    myColor: "w",
    pc: null,
    dc: null,
    game: null,
    over: true,
    flipped: false,
    sel: null,
    targets: [],
    promo: null,
    undoPending: false,
    undoPromptOpen: false,
    wantMe: false,
    wantThem: false,
    resultTitle: "",
    resultBase: "",
    resultCanRematch: false,
    resultSummary: "",
    pairRun: 0,
    connectTimer: null,
    noticeTimer: null,
    offerCode: "",
    answerCode: "",
    scanRun: 0,
    scanImageRun: 0,
    scanStream: null,
    scanCanvas: null,
    scanOnPayload: null,
    scanExpected: null,
    modalFocus: null,
    resultNote: ""
  };

  var els = {};

  function $(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return "&#" + c.charCodeAt(0) + ";";
    });
  }

  /* ---------------------------------------------------------------------
   * Styles. All custom rules are scoped to the add-on or the offline view.
   * Existing Chess Arena classes (.hero, .card, .cta, .ghost, .square,
   * .piece, .game-layout, .action-grid, .modal, .dialog, ...) do the rest.
   * ------------------------------------------------------------------- */
  var CSS = [
    "#o1NavBtn{white-space:nowrap}",
    "#v-offline .o1-setup-card{display:flex;flex-direction:column;gap:8px;margin:0}",
    "#v-offline .o1-setup-card p{margin:0;color:var(--muted);line-height:1.55}",
    "#v-offline .o1-setup-card .o1-card-icon{font-size:1.9rem;line-height:1;width:48px;height:48px;border-radius:14px;background:var(--bg2);display:grid;place-items:center}",
    "#v-offline .o1-setup-card .wide{margin-top:8px}",
    "#v-offline .o1-small{font-size:.86rem}",
    "#v-offline .o1-footnote{margin:14px 0 0}",
    "#v-offline .o1-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}",
    "#v-offline .o1-step{display:flex;flex-direction:column;gap:4px;background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:13px}",
    "#v-offline .o1-step-icon{font-size:1.35rem;line-height:1.2}",
    "#v-offline .o1-step small{line-height:1.45;font-size:.84rem}",
    "#v-offline .o1-game-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px}",
    "#v-offline .o1-game-head h1{margin:2px 0 0}",
    "#v-offline .o1-chip{display:inline-flex;align-items:center;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:7px 12px;font-size:.82rem;font-weight:700;color:var(--muted);margin-bottom:6px}",
    "#v-offline .o1-chip[data-state=warn]{color:#ffcf77;border-color:#8a6a2f}",
    "#v-offline .o1-side-tag{margin-left:auto;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:.78rem;color:var(--muted);font-weight:700}",
    "#v-offline .o1-notice{padding:12px;border-radius:10px;background:rgba(129,182,76,.12);border:1px solid var(--accent);font-size:.9rem;line-height:1.45}",
    "#v-offline .action-grid button:disabled{opacity:.45;cursor:not-allowed;transform:none;filter:none}",
    "#v-offline .o1-conn{display:flex;align-items:center;gap:8px;margin:0 0 8px}",
    "#v-offline .o1-dot{width:9px;height:9px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px rgba(255,255,255,.08);flex:none}",
    "#v-offline .o1-conn+.o1-small{margin:0}",
    "#offlineBoard{width:var(--board);height:var(--board);max-width:100%;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);overflow:hidden;border-radius:9px;box-shadow:0 12px 35px #0007}",
    ".o1-modal{z-index:30}",
    "#o1PairModal{z-index:32}",
    "#o1PromoModal{z-index:36}",
    "#o1UndoModal{z-index:37}",
    "#o1ResultModal{z-index:38}",
    "#o1ScanModal{z-index:45}",
    ".o1-pair-dialog{width:min(100%,540px);max-height:calc(100vh - 32px);overflow:auto}",
    ".o1-pair-dialog h2{outline:none}",
    ".o1-pair-dialog h3{margin:2px 0 0;font-size:1rem}",
    ".o1-lead{margin:0;color:var(--muted);line-height:1.55;font-size:.93rem}",
    ".o1-lead b{color:var(--text)}",
    ".o1-qr-wrap{display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center}",
    ".o1-qr{background:#fff;border-radius:12px;padding:14px;width:min(300px,100%);aspect-ratio:1/1;display:grid;place-items:center;flex:none;overflow:hidden}",
    ".o1-qr img{display:block!important;width:100%!important;height:100%!important;object-fit:contain}",
    ".o1-qr canvas{display:none!important}",
    ".o1-copy-details{width:100%}",
    ".o1-copy-details summary{cursor:pointer;color:var(--muted);font-size:.86rem;font-weight:650;padding:4px 0}",
    ".o1-code{width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:9px;padding:10px;color:var(--text);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.76rem;line-height:1.45;word-break:break-all;resize:vertical;margin-top:6px}",
    ".o1-copy-btn{margin-top:6px}",
    ".o1-pair-next{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line);padding-top:12px}",
    ".o1-pair-next .cta,.o1-pair-next .ghost,.o1-pair-dialog>.cta,.o1-pair-dialog>.ghost{width:100%}",
    ".o1-paste-label{color:var(--muted);font-size:.86rem;font-weight:650}",
    ".o1-or{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:.8rem}",
    ".o1-or:before,.o1-or:after{content:\"\";height:1px;background:var(--line);flex:1}",
    ".o1-pair-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:10px}",
    ".o1-wait{display:inline-flex;align-items:center;gap:8px;color:var(--muted);font-size:.86rem;line-height:1.4}",
    ".o1-spinner{width:14px;height:14px;border:2px solid var(--line);border-top-color:var(--accent);border-radius:50%;display:inline-block;animation:o1spin .9s linear infinite;flex:none}",
    "@keyframes o1spin{to{transform:rotate(360deg)}}",
    ".o1-btn-row{display:flex;gap:8px;flex-wrap:wrap}",
    ".o1-btn-row .cta,.o1-btn-row .ghost{flex:1 1 150px}",
    ".o1-pair-loading{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;padding:18px 0}",
    ".o1-pair-loading .o1-spinner{width:28px;height:28px;border-width:3px}",
    ".o1-scan-dialog{width:min(100%,480px);max-height:calc(100vh - 32px);overflow:auto}",
    ".o1-scan-stage{position:relative;background:#000;border-radius:12px;overflow:hidden;aspect-ratio:4/3;display:grid;place-items:center}",
    ".o1-scan-stage video{width:100%;height:100%;object-fit:cover;display:block}",
    ".o1-scan-frame{position:absolute;width:62%;aspect-ratio:1/1;border:3px solid var(--accent);border-radius:14px;box-shadow:0 0 0 100vmax rgba(0,0,0,.28);pointer-events:none}",
    ".o1-scan-dialog .error{min-height:1.2em;margin:0;font-size:.86rem}",
    ".o1-scan-file{display:none}",
    ".o1-scan-tip{margin:0;font-size:.84rem;line-height:1.45}",
    "@media(max-width:600px){.o1-qr{width:min(300px,100%);padding:12px}.o1-pair-dialog{padding:20px}.o1-scan-dialog{padding:18px}}"
  ].join("");

  /* ---------------------------------------------------------------------
   * Markup injected into the existing page.
   * ------------------------------------------------------------------- */
  var VIEW_HTML = [
    '<section class="view off" id="v-offline" aria-labelledby="o1Title">',
    '  <div id="o1Setup">',
    '    <div class="hero">',
    '      <div>',
    '        <div class="eyebrow">OFFLINE 1V1</div>',
    '        <h1 id="o1Title">Two devices. One board. No game server.</h1>',
    '        <p>Play a friend on the same Wi-Fi or hotspot. Pair with a QR code, then play chess directly between your devices. No accounts and no game server. Internet is only needed to open this page.</p>',
    '        <div class="row">',
    '          <button class="cta" id="o1HostBtn" type="button">♔ Host a game</button>',
    '          <button class="ghost" id="o1JoinBtn" type="button">♚ Join a game</button>',
    '        </div>',
    '      </div>',
    '      <div class="hero-piece" aria-hidden="true">♞</div>',
    '    </div>',
    '    <div class="grid2">',
    '      <div class="card o1-setup-card">',
    '        <div class="o1-card-icon" aria-hidden="true">📡</div>',
    '        <h2>Host a game</h2>',
    '        <p>Create a pairing code and show it to your friend. Your side is picked at random. The guest takes the other side.</p>',
    '        <button class="cta wide" id="o1HostBtn2" type="button">Create host code</button>',
    '      </div>',
    '      <div class="card o1-setup-card">',
    '        <div class="o1-card-icon" aria-hidden="true">📲</div>',
    '        <h2>Join a game</h2>',
    '        <p>Scan the host\'s QR code with your camera, or pick a screenshot of it. No camera? Paste the host\'s code. Then show your reply to the host.</p>',
    '        <p class="muted o1-small">Both devices must be on the same Wi-Fi or hotspot. Internet is only needed to open this page.</p>',
    '        <button class="cta wide" id="o1JoinBtn2" type="button">Join with QR or text code</button>',
    '      </div>',
    '    </div>',
    '    <div class="card">',
    '      <h2>How pairing works</h2>',
    '      <div class="o1-steps">',
    '        <div class="o1-step"><span class="o1-step-icon" aria-hidden="true">1️⃣</span><b>Host shows a QR code</b><small>The host creates an invite and shows its QR code.</small></div>',
    '        <div class="o1-step"><span class="o1-step-icon" aria-hidden="true">2️⃣</span><b>Guest scans or picks the QR</b><small>The guest scans it with a camera or picks a screenshot. Then the guest shows a reply QR.</small></div>',
    '        <div class="o1-step"><span class="o1-step-icon" aria-hidden="true">3️⃣</span><b>Host scans or picks the reply</b><small>The host scans it or picks a screenshot. The devices connect directly.</small></div>',
    '      </div>',
    '      <p class="muted o1-small o1-footnote">No game data goes to a server. The devices use a direct WebRTC link on the same Wi-Fi or hotspot. Internet is only needed to open this page. After both devices have it open, pairing and play need no internet. Scan with a camera or pick a QR image; copy-and-paste codes work without a camera.</p>',
    '    </div>',
    '  </div>',
    '  <div id="o1Game" class="off">',
    '    <div class="o1-game-head">',
    '      <div><div class="eyebrow">OFFLINE 1V1</div><h1>Chess game</h1></div>',
    '      <span class="o1-chip" id="o1LinkChip" data-state="ok">📶 Connected locally</span>',
    '    </div>',
    '    <div class="game-layout">',
    '      <div class="board-column">',
    '        <div class="player-strip" id="o1TopPlayer">',
    '          <span class="avatar" id="o1TopAvatar">♟</span>',
    '          <div><b id="o1TopName">Opponent</b><small id="o1TopColor">White</small></div>',
    '          <span class="o1-side-tag" id="o1TopTag">Host</span>',
    '        </div>',
    '        <div id="offlineBoard" role="group" aria-label="Offline chess board"></div>',
    '        <div class="player-strip" id="o1BottomPlayer">',
    '          <span class="avatar" id="o1BottomAvatar">♙</span>',
    '          <div><b id="o1BottomName">You</b><small id="o1BottomColor">Black</small></div>',
    '          <span class="o1-side-tag" id="o1BottomTag">Guest</span>',
    '        </div>',
    '      </div>',
    '      <aside class="game-sidebar">',
    '        <div class="status" id="o1Status" role="status" aria-live="polite">White to move</div>',
    '        <div class="o1-notice off" id="o1Notice" role="status" aria-live="polite"></div>',
    '        <div class="card">',
    '          <h2>Game controls</h2>',
    '          <div class="action-grid">',
    '            <button type="button" id="o1UndoBtn" title="Ask your opponent to take back your last move">↶ Undo</button>',
    '            <button type="button" id="o1FlipBtn">⇅ Flip board</button>',
    '            <button type="button" id="o1ResignBtn">Resign</button>',
    '            <button type="button" id="o1LeaveBtn">Leave game</button>',
    '          </div>',
    '        </div>',
    '        <div class="card">',
    '          <h2>Move history</h2>',
    '          <ol id="o1Moves" class="move-list" aria-live="polite"></ol>',
    '        </div>',
    '        <div class="card">',
    '          <h2>Connection</h2>',
    '          <p class="o1-conn"><span class="o1-dot" aria-hidden="true"></span><b>Direct device link</b></p>',
    '          <p class="muted o1-small">Moves travel straight between the two devices on this Wi-Fi or hotspot. After both devices have this page open, the game uses no internet.</p>',
    '        </div>',
    '      </aside>',
    '    </div>',
    '  </div>',
    '</section>'
  ].join("\n");

  var MODALS_HTML = [
    '<div class="modal off o1-modal" id="o1PairModal" role="dialog" aria-modal="true" aria-labelledby="o1PairTitle">',
    '  <div class="dialog o1-pair-dialog" id="o1PairDialog"></div>',
    '</div>',
    '<div class="modal off o1-modal" id="o1ScanModal" role="dialog" aria-modal="true" aria-labelledby="o1ScanTitle">',
    '  <div class="dialog o1-scan-dialog">',
    '    <button type="button" class="modal-close" id="o1ScanClose" aria-label="Close scanner">×</button>',
    '    <h2 id="o1ScanTitle" tabindex="-1">Scan QR code</h2>',
    '    <p class="muted" id="o1ScanHint">Point the camera at the QR code, or choose a QR image.</p>',
    '    <div class="o1-scan-stage"><video id="o1ScanVideo" playsinline muted></video><div class="o1-scan-frame" aria-hidden="true"></div></div>',
    '    <p class="error" id="o1ScanError" role="alert"></p>',
    '    <input type="file" id="o1ScanFile" class="o1-scan-file" accept="image/*" tabindex="-1" aria-hidden="true">',
    '    <div class="o1-btn-row"><button type="button" class="cta" id="o1ScanPickBtn">🖼️ Choose QR image</button><button type="button" class="ghost" id="o1ScanCancel">Cancel</button></div>',
    '    <p class="muted o1-scan-tip">No camera? Send a screenshot of the QR code to this device, then choose the image here. Or close this and paste the text code.</p>',
    '  </div>',
    '</div>',
    '<div class="modal off o1-modal" id="o1PromoModal" role="dialog" aria-modal="true" aria-labelledby="o1PromoTitle">',
    '  <div class="dialog">',
    '    <h2 id="o1PromoTitle">Promote your pawn</h2>',
    '    <div class="promotion-options" id="o1PromoOptions">',
    '      <button type="button" data-o1-piece="q" aria-label="Queen">♕</button>',
    '      <button type="button" data-o1-piece="r" aria-label="Rook">♖</button>',
    '      <button type="button" data-o1-piece="b" aria-label="Bishop">♗</button>',
    '      <button type="button" data-o1-piece="n" aria-label="Knight">♘</button>',
    '    </div>',
    '    <button type="button" class="ghost" id="o1PromoCancel">Cancel</button>',
    '  </div>',
    '</div>',
    '<div class="modal off o1-modal" id="o1UndoModal" role="dialog" aria-modal="true" aria-labelledby="o1UndoTitle">',
    '  <div class="dialog">',
    '    <h2 id="o1UndoTitle">Undo move?</h2>',
    '    <p id="o1UndoText" class="muted">Your opponent wants to take back their last move.</p>',
    '    <button type="button" class="cta" id="o1UndoAccept">Accept undo</button>',
    '    <button type="button" class="ghost" id="o1UndoDecline">Keep moves</button>',
    '  </div>',
    '</div>',
    '<div class="modal off o1-modal" id="o1ResultModal" role="dialog" aria-modal="true" aria-labelledby="o1ResultTitle">',
    '  <div class="dialog">',
    '    <h2 id="o1ResultTitle">Game over</h2>',
    '    <p id="o1ResultMessage" class="muted"></p>',
    '    <button type="button" class="cta" id="o1AgainBtn">Play again</button>',
    '    <button type="button" class="ghost" id="o1ResultLeaveBtn">Leave</button>',
    '  </div>',
    '</div>'
  ].join("\n");

  /* ---------------------------------------------------------------------
   * Small helpers.
   * ------------------------------------------------------------------- */
  function modalOpen(el) { return !!el && !el.classList.contains("off"); }

  function anyOfflineModalOpen() {
    return modalOpen(els.pairModal) || modalOpen(els.scanModal) || modalOpen(els.promoModal) ||
      modalOpen(els.undoModal) || modalOpen(els.resultModal);
  }

  function topOpenModal() {
    var order = [els.scanModal, els.resultModal, els.undoModal, els.promoModal, els.pairModal];
    for (var i = 0; i < order.length; i++) {
      if (modalOpen(order[i])) return order[i];
    }
    return null;
  }

  function focusableIn(container) {
    if (!container) return [];
    var nodes = container.querySelectorAll('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].getClientRects().length) out.push(nodes[i]);
    }
    return out;
  }

  function refreshModalLayer() {
    var top = topOpenModal();
    var kids = document.body ? document.body.children : [];
    for (var i = 0; i < kids.length; i++) {
      var kid = kids[i];
      if (!kid || kid.tagName === "SCRIPT" || kid.tagName === "STYLE") continue;
      // The top dialog stays usable; the page and any lower dialogs are inert.
      kid.inert = !!top && kid !== top;
    }
  }

  function openModal(el) {
    if (!el) return;
    if (!topOpenModal()) {
      var active = document.activeElement;
      state.modalFocus = active && active !== document.body ? active : null;
    }
    el.classList.remove("off");
    refreshModalLayer();
  }

  function closeModal(el) {
    if (!el || el.classList.contains("off")) return;
    el.classList.add("off");
    refreshModalLayer();
    if (!topOpenModal() && state.modalFocus) {
      var target = state.modalFocus;
      state.modalFocus = null;
      if (target.isConnected && target.getClientRects().length && !target.closest("[inert]")) {
        try { target.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    }
  }

  function otherColor(color) { return OTHER[color]; }

  function setNotice(text, ms) {
    if (!els.notice) return;
    clearTimeout(state.noticeTimer);
    state.noticeTimer = null;
    if (!text) {
      els.notice.textContent = "";
      els.notice.classList.add("off");
      return;
    }
    els.notice.textContent = text;
    els.notice.classList.remove("off");
    if (ms) {
      state.noticeTimer = setTimeout(function () {
        if (els.notice.textContent === text) setNotice("");
      }, ms);
    }
  }

  function sdpHasCandidate(sdp) {
    return typeof sdp === "string" && /(^|\r?\n)a=candidate:/.test(sdp);
  }

  function b64urlEncode(bytes) {
    var binary = "";
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64urlDecode(text) {
    var normalized = text.replace(/-/g, "+").replace(/_/g, "/");
    while (normalized.length % 4) normalized += "=";
    var binary = atob(normalized);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function encodePairingCode(payload) {
    var bytes = new TextEncoder().encode(JSON.stringify(payload));
    var packed = window.pako.deflate(bytes, { level: 9 });
    return "CA1:" + (payload.t === "offer" ? "O" : "A") + ":" + b64urlEncode(packed);
  }

  function parsePairingCode(raw) {
    if (typeof raw !== "string") return null;
    var text = raw.replace(/\s+/g, "");
    if (!text || text.length > 16000) return null;
    var match = CODE_RE.exec(text);
    if (!match) return null;
    var type = match[1] === "O" ? "offer" : "answer";
    try {
      if (!window.pako) return null;
      var packed = b64urlDecode(match[2]);
      if (!packed.length || packed.length > 12000) return null;
      var json = window.pako.inflate(packed, { to: "string" });
      var payload = JSON.parse(json);
      if (!payload || payload.v !== 1 || payload.t !== type) return null;
      if (typeof payload.s !== "string" || payload.s.length < 40 || payload.s.length > 25000) return null;
      if (!/^v=0\r?\n/.test(payload.s) || !sdpHasCandidate(payload.s)) return null;
      if (type === "offer" && payload.c !== "w" && payload.c !== "b") return null;
      if (type === "answer" && payload.c !== undefined) return null;
      var result = { v: 1, t: type, s: payload.s };
      if (type === "offer") result.c = payload.c;
      return { t: type, payload: result };
    } catch (err) {
      return null;
    }
  }

  async function copyFrom(selector, btn) {
    var el = document.querySelector(selector);
    if (!el) return;
    var text = typeof el.value === "string" ? el.value : el.textContent;
    var ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (err) { ok = false; }
    if (!ok) {
      try {
        el.focus();
        if (typeof el.select === "function") el.select();
        ok = document.execCommand("copy");
      } catch (err) { ok = false; }
    }
    if (!btn.dataset.o1Label) btn.dataset.o1Label = btn.textContent;
    btn.textContent = ok ? "Copied ✓" : "Select the code and copy it";
    clearTimeout(btn._o1CopyTimer);
    btn._o1CopyTimer = setTimeout(function () {
      btn.textContent = btn.dataset.o1Label;
    }, 1600);
  }

  function renderQr(container, text) {
    container.innerHTML = "";
    if (!window.QRCode) {
      container.textContent = "QR code is unavailable. Use the copyable code below.";
      return;
    }
    try {
      new window.QRCode(container, {
        text: text,
        width: 480,
        height: 480,
        colorDark: "#1f1e1b",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.L
      });
      var img = container.querySelector("img");
      if (img) img.alt = "Pairing QR code";
    } catch (err) {
      container.textContent = "QR code is too dense for this device. Use the copyable code below.";
    }
  }

  function waitForIce(pc, timeoutMs) {
    return new Promise(function (resolve) {
      if (pc.iceGatheringState === "complete") { resolve(); return; }
      var settled = false;
      var timer = null;
      function finish() {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", onState);
        pc.removeEventListener("icecandidate", onCandidate);
        resolve();
      }
      function onState() {
        if (pc.iceGatheringState === "complete") finish();
      }
      function onCandidate(event) {
        if (!event.candidate) finish();
      }
      timer = setTimeout(finish, timeoutMs || 3500);
      pc.addEventListener("icegatheringstatechange", onState);
      pc.addEventListener("icecandidate", onCandidate);
    });
  }

  function createLocalPeer() {
    return new RTCPeerConnection({ iceServers: [], iceCandidatePoolSize: 0 });
  }

  function send(obj) {
    if (!state.dc || state.dc.readyState !== "open") return false;
    try {
      state.dc.send(JSON.stringify(obj));
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ---------------------------------------------------------------------
   * Pairing UI.
   * ------------------------------------------------------------------- */
  function setPairHtml(html) {
    els.pairDialog.innerHTML = '<button type="button" class="modal-close" data-o1-close-pair aria-label="Close pairing">×</button>' + html;
  }

  function focusPairTitle() {
    var title = document.getElementById("o1PairTitle");
    if (title) {
      try { title.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }
  }

  function openPairModal() { openModal(els.pairModal); }
  function closePairModal() {
    closeModal(els.pairModal);
    if (els.pairDialog) els.pairDialog.innerHTML = "";
  }

  function renderPairLoading(title, text) {
    openPairModal();
    setPairHtml(
      '<h2 id="o1PairTitle" tabindex="-1">' + esc(title) + '</h2>' +
      '<div class="o1-pair-loading"><span class="o1-spinner" aria-hidden="true"></span><p class="o1-lead">' + esc(text) + '</p></div>' +
      '<div class="o1-btn-row"><button type="button" class="ghost" data-o1-close-pair>Cancel</button></div>'
    );
  }

  function renderPairError(message) {
    state.pairRun++;
    teardownPeer();
    state.phase = "idle";
    state.role = null;
    state.offerCode = "";
    state.answerCode = "";
    openPairModal();
    setPairHtml(
      '<h2 id="o1PairTitle" tabindex="-1">Could not connect</h2>' +
      '<p class="o1-lead">' + esc(message || "The pairing did not finish. Try again.") + '</p>' +
      '<div class="o1-btn-row"><button type="button" class="cta" data-o1-close-pair>Back</button></div>'
    );
    focusPairTitle();
  }

  function renderJoinEntry() {
    openPairModal();
    setPairHtml(
      '<h2 id="o1PairTitle" tabindex="-1">Join a game</h2>' +
      '<p class="o1-lead">Scan the host\'s QR code, choose a QR image, or paste their invite code below.</p>' +
      '<button type="button" class="cta" id="o1ScanHostBtn">📷 Scan host QR code</button>' +
      '<div class="o1-or" aria-hidden="true"><span>or paste the invite code</span></div>' +
      '<textarea class="o1-code" id="o1OfferInput" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="CA1:O:..." aria-label="Host invite code"></textarea>' +
      '<div class="error" id="o1PairError" role="alert"></div>' +
      '<button type="button" class="ghost" id="o1JoinContinueBtn">Continue with pasted code</button>' +
      '<div class="o1-pair-foot"><span class="o1-wait">After this page is open, pairing uses no internet.</span><button type="button" class="text-button" data-o1-close-pair>Cancel</button></div>'
    );
    focusPairTitle();
  }

  function renderHostOffer(code, color) {
    state.offerCode = code;
    openPairModal();
    setPairHtml(
      '<h2 id="o1PairTitle" tabindex="-1">Host a game</h2>' +
      '<p class="o1-lead">You play <b>' + COLOR_NAME[color] + '</b>. Show this QR code to your friend on the same Wi-Fi or hotspot.</p>' +
      '<div class="o1-qr-wrap"><div class="o1-qr" id="o1Qr" role="img" aria-label="Host pairing QR code"></div><small class="muted">Your friend scans this QR or picks a screenshot of it.</small></div>' +
      '<details class="o1-copy-details"><summary>No camera? Copy the invite code</summary>' +
      '<textarea class="o1-code" id="o1OfferCode" readonly rows="3" spellcheck="false" aria-label="Host invite code"></textarea>' +
      '<button type="button" class="ghost o1-copy-btn" data-o1-copy="#o1OfferCode">Copy invite code</button></details>' +
      '<div class="o1-pair-next">' +
      '<h3>Get your friend\'s reply</h3>' +
      '<p class="o1-lead o1-small">When your friend shows a reply QR code, scan it here, choose its image, or paste their reply code.</p>' +
      '<button type="button" class="cta" id="o1ScanReplyBtn">📷 Scan reply QR</button>' +
      '<label class="o1-paste-label" for="o1AnswerInput">Or paste the reply code</label>' +
      '<textarea class="o1-code" id="o1AnswerInput" rows="2" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="CA1:A:..." aria-label="Reply code"></textarea>' +
      '<div class="error" id="o1PairError" role="alert"></div>' +
      '<button type="button" class="ghost" id="o1ConnectBtn">Connect with reply code</button>' +
      '</div>' +
      '<div class="o1-pair-foot"><span class="o1-wait" id="o1WaitMsg"><span class="o1-spinner" aria-hidden="true"></span> Waiting for your friend…</span><button type="button" class="text-button" data-o1-close-pair>Cancel</button></div>'
    );
    var area = document.getElementById("o1OfferCode");
    if (area) area.value = code;
    var qr = document.getElementById("o1Qr");
    if (qr) renderQr(qr, code);
    focusPairTitle();
  }

  function renderGuestAnswer(code, myColor) {
    state.answerCode = code;
    openPairModal();
    setPairHtml(
      '<h2 id="o1PairTitle" tabindex="-1">Send your reply</h2>' +
      '<p class="o1-lead">You play <b>' + COLOR_NAME[myColor] + '</b>. Show this QR code to the host so they can finish pairing.</p>' +
      '<div class="o1-qr-wrap"><div class="o1-qr" id="o1ReplyQr" role="img" aria-label="Reply QR code"></div><small class="muted">The host scans this reply QR or picks a screenshot of it.</small></div>' +
      '<details class="o1-copy-details"><summary>No camera? Copy the reply code</summary>' +
      '<textarea class="o1-code" id="o1AnswerCode" readonly rows="3" spellcheck="false" aria-label="Reply code"></textarea>' +
      '<button type="button" class="ghost o1-copy-btn" data-o1-copy="#o1AnswerCode">Copy reply code</button></details>' +
      '<div class="o1-pair-foot"><span class="o1-wait"><span class="o1-spinner" aria-hidden="true"></span> Waiting for the host to scan or pick your reply…</span><button type="button" class="text-button" data-o1-close-pair>Cancel</button></div>'
    );
    var area = document.getElementById("o1AnswerCode");
    if (area) area.value = code;
    var qr = document.getElementById("o1ReplyQr");
    if (qr) renderQr(qr, code);
    focusPairTitle();
  }

  function setHostWait(text) {
    var el = document.getElementById("o1WaitMsg");
    if (!el) return;
    el.innerHTML = '<span class="o1-spinner" aria-hidden="true"></span> ';
    el.appendChild(document.createTextNode(text));
  }

  function setHostInputsDisabled(disabled) {
    ["o1ScanReplyBtn", "o1AnswerInput", "o1ConnectBtn"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.disabled = !!disabled;
    });
  }

  function setPairError(message) {
    var el = document.getElementById("o1PairError");
    if (el) el.textContent = message || "";
  }

  /* ---------------------------------------------------------------------
   * QR scanner. Uses the camera when available and can also decode a QR
   * image file, so no camera is needed. Live camera use needs a secure
   * context (HTTPS or localhost).
   * ------------------------------------------------------------------- */
  function setScanError(message) {
    var el = $("o1ScanError");
    if (el && el.textContent !== message) el.textContent = message;
  }

  function handleScannedText(raw) {
    if (!modalOpen(els.scanModal)) return false;
    var parsed = parsePairingCode(raw);
    if (!parsed) {
      setScanError("That QR code is not a Chess Arena pairing code.");
      return false;
    }
    if (parsed.t !== state.scanExpected) {
      setScanError(state.scanExpected === "offer"
        ? "That is a reply code. Scan the host's invite QR code."
        : "That is a host invite code. Scan your friend's reply QR code.");
      return false;
    }
    var callback = state.scanOnPayload;
    closeScanner();
    if (callback) callback(parsed);
    return true;
  }

  function closeScanner() {
    state.scanRun++;
    state.scanImageRun++;
    state.scanOnPayload = null;
    state.scanExpected = null;
    if (state.scanStream) {
      try { state.scanStream.getTracks().forEach(function (track) { track.stop(); }); } catch (err) { /* ignore */ }
      state.scanStream = null;
    }
    var video = $("o1ScanVideo");
    if (video) {
      try { video.pause(); } catch (err) { /* ignore */ }
      video.onloadedmetadata = null;
      try { video.srcObject = null; } catch (err) { /* ignore */ }
    }
    var fileInput = $("o1ScanFile");
    if (fileInput) fileInput.value = "";
    closeModal(els.scanModal);
    var err = $("o1ScanError");
    if (err) err.textContent = "";
  }

  function openScanner(title, hint, expectedType, onPayload) {
    var run = ++state.scanRun;
    state.scanExpected = expectedType;
    state.scanOnPayload = onPayload;
    var titleEl = $("o1ScanTitle");
    var hintEl = $("o1ScanHint");
    var errEl = $("o1ScanError");
    if (titleEl) titleEl.textContent = title;
    if (hintEl) hintEl.textContent = hint;
    if (errEl) errEl.textContent = "";
    openModal(els.scanModal);
    if (titleEl) {
      try { titleEl.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }

    if (typeof window.jsQR !== "function") {
      setScanError("The QR decoding library did not load. Close this and use the copy-and-paste code instead.");
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || !window.isSecureContext) {
      setScanError("Camera scanning is not available here. Choose a QR image below, or close this and paste the code.");
      return;
    }

    setScanError("Starting camera…");
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(function (stream) {
      if (run !== state.scanRun || !modalOpen(els.scanModal)) {
        stream.getTracks().forEach(function (track) { try { track.stop(); } catch (err) { /* ignore */ } });
        return;
      }
      state.scanStream = stream;
      var video = $("o1ScanVideo");
      if (!video) return;
      video.muted = true;
      video.setAttribute("playsinline", "");
      video.srcObject = stream;
      var started = false;
      function start() {
        if (started || run !== state.scanRun) return;
        started = true;
        setScanError("");
        var played = video.play();
        if (played && typeof played.catch === "function") played.catch(function () {});
        scanLoop(run);
      }
      if (video.readyState >= 2) start();
      else video.onloadedmetadata = start;
    }).catch(function (err) {
      if (run !== state.scanRun) return;
      var name = err && err.name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setScanError("Camera permission was blocked. Allow camera access, or choose a QR image below.");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setScanError("No usable camera was found. Choose a QR image below, or close this and paste the code.");
      } else {
        setScanError("The camera could not start. Choose a QR image below, or close this and paste the code.");
      }
    });
  }

  function scanLoop(run) {
    if (run !== state.scanRun || !modalOpen(els.scanModal)) return;
    var video = $("o1ScanVideo");
    if (video && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
      try {
        if (!state.scanCanvas) state.scanCanvas = document.createElement("canvas");
        var canvas = state.scanCanvas;
        var scale = Math.min(1, 720 / video.videoWidth);
        var width = Math.max(1, Math.round(video.videoWidth * scale));
        var height = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        var ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, width, height);
        var image = ctx.getImageData(0, 0, width, height);
        var result = window.jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
        if (result && result.data) {
          if (handleScannedText(result.data)) return;
        }
      } catch (err) {
        /* A frame can fail while the video is starting. Keep scanning. */
      }
    }
    setTimeout(function () { scanLoop(run); }, 140);
  }

  function drawQrSource(img, maxDim) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    var longest = Math.max(w, h);
    var scale = maxDim ? Math.min(1, maxDim / longest) : 1;
    if (maxDim && longest < 420 && maxDim > longest) scale = Math.min(2, maxDim / longest);
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    var image = ctx.getImageData(0, 0, cw, ch);
    return window.jsQR(image.data, cw, ch, { inversionAttempts: "attemptBoth" });
  }

  function readQrFromImage(img) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var longest = Math.max(w, h);
    if (!longest) return null;
    var sizes = [];
    // Native resolution keeps a small QR code in a tall full-page screenshot sharp.
    if (w * h <= 8000000) sizes.push(0);
    var caps = [2400, 1500, 1000];
    for (var i = 0; i < caps.length; i++) {
      if (longest > caps[i]) sizes.push(caps[i]);
    }
    if (longest < 420) sizes.push(Math.min(longest * 2, 900));
    if (!sizes.length) sizes.push(2400);
    for (var j = 0; j < sizes.length; j++) {
      try {
        var result = drawQrSource(img, sizes[j]);
        if (result && result.data) return result.data;
      } catch (err) { /* try the next size */ }
    }
    return null;
  }

  function decodeScanImage(file) {
    if (!modalOpen(els.scanModal) || !file) return;
    var run = state.scanRun;
    var imageRun = ++state.scanImageRun;
    if (file.type && file.type.indexOf("image/") !== 0) {
      setScanError("That file is not an image. Choose a PNG or JPEG screenshot of the QR code.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setScanError("That image is too large. Choose a smaller screenshot of the QR code.");
      return;
    }
    if (typeof window.jsQR !== "function") {
      setScanError("The QR decoding library did not load. Close this and use the copy-and-paste code instead.");
      return;
    }
    var url;
    try { url = URL.createObjectURL(file); } catch (err) {
      setScanError("The image could not be opened. Choose a PNG or JPEG screenshot of the QR code.");
      return;
    }
    setScanError("Reading QR image…");
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      if (run !== state.scanRun || imageRun !== state.scanImageRun || !modalOpen(els.scanModal)) return;
      var text = readQrFromImage(img);
      if (!text) {
        setScanError("No QR code was found in that image. Choose a clear screenshot of the QR code, or paste the code instead.");
        return;
      }
      setScanError("");
      handleScannedText(text);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      if (run !== state.scanRun || imageRun !== state.scanImageRun || !modalOpen(els.scanModal)) return;
      setScanError("That file is not a readable image. Choose a PNG or JPEG screenshot of the QR code.");
    };
    img.src = url;
  }

  /* ---------------------------------------------------------------------
   * WebRTC pairing and channel handling.
   * ------------------------------------------------------------------- */
  function wireChannel(channel, role) {
    state.dc = channel;
    if (role) state.role = role;
    channel.onopen = function () {
      if (state.dc !== channel) return;
      handleChannelOpen();
    };
    channel.onmessage = function (event) {
      if (state.dc !== channel) return;
      handleChannelMessage(event.data);
    };
    channel.onclose = function () {
      if (state.dc !== channel) return;
      if (state.phase === "playing") {
        if (state.over) dropRematch("Opponent left the game. Rematch is not available.");
        else endConnection("Connection ended", "The connection to your opponent was lost.");
      } else {
        renderPairError("The connection closed before the game started. Try again.");
      }
    };
    channel.onerror = function () {};
    if (channel.readyState === "open") handleChannelOpen();
  }

  function wirePeer(pc) {
    function linkFailed() {
      if (state.pc !== pc) return;
      if (state.phase === "playing") {
        if (state.over) dropRematch("The connection ended. Rematch is not available.");
        else endConnection("Connection ended", "The link to your opponent was lost. Make sure both devices stay on the same Wi-Fi or hotspot.");
      } else {
        renderPairError("Could not reach the other device. Make sure both devices are on the same Wi-Fi or hotspot, then try again.");
      }
    }
    pc.onconnectionstatechange = function () {
      if (state.pc !== pc) return;
      if (pc.connectionState === "failed") linkFailed();
      else if (pc.connectionState === "disconnected" && state.phase === "playing") updateLinkChip("warn");
      else if (pc.connectionState === "connected" && state.phase === "playing") updateLinkChip("ok");
    };
    pc.oniceconnectionstatechange = function () {
      if (state.pc !== pc) return;
      if (pc.iceConnectionState === "failed") linkFailed();
      else if (pc.iceConnectionState === "disconnected" && state.phase === "playing") updateLinkChip("warn");
      else if (pc.iceConnectionState === "connected" && state.phase === "playing") updateLinkChip("ok");
    };
  }

  function teardownPeer() {
    clearTimeout(state.connectTimer);
    state.connectTimer = null;
    closeScanner();
    var dc = state.dc;
    var pc = state.pc;
    state.dc = null;
    state.pc = null;
    if (dc) {
      dc.onopen = null;
      dc.onmessage = null;
      dc.onclose = null;
      dc.onerror = null;
      try { dc.close(); } catch (err) { /* ignore */ }
    }
    if (pc) {
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;
      pc.ondatachannel = null;
      try { pc.close(); } catch (err) { /* ignore */ }
    }
    state.phase = "idle";
    state.role = null;
    state.undoPending = false;
    state.undoPromptOpen = false;
  }

  function cancelPairing() {
    state.pairRun++;
    teardownPeer();
    closePairModal();
    state.phase = "idle";
    state.role = null;
    state.hostColor = "w";
    state.myColor = "w";
    state.offerCode = "";
    state.answerCode = "";
    return state.pairRun;
  }

  function armConnectTimeout(pc, ms) {
    clearTimeout(state.connectTimer);
    state.connectTimer = setTimeout(function () {
      if (state.pc !== pc || state.phase === "playing") return;
      renderPairError("Could not connect to the other device. Make sure both devices are on the same Wi-Fi or hotspot, then try again.");
    }, ms);
  }

  async function hostGame() {
    if (typeof window.RTCPeerConnection !== "function") {
      openPairModal();
      setPairHtml(
        '<h2 id="o1PairTitle" tabindex="-1">Browser not supported</h2>' +
        '<p class="o1-lead">This browser cannot make a direct device connection. Use a current version of Chrome, Edge, Firefox, or Safari.</p>' +
        '<div class="o1-btn-row"><button type="button" class="cta" data-o1-close-pair>Back</button></div>'
      );
      focusPairTitle();
      return;
    }
    var run = cancelPairing();
    var hostColor = Math.random() < 0.5 ? "w" : "b";
    state.role = "host";
    state.phase = "connecting";
    state.hostColor = hostColor;
    state.myColor = hostColor;
    renderPairLoading("Creating invite…", "Preparing a private pairing code for your devices.");
    try {
      var pc = createLocalPeer();
      state.pc = pc;
      wirePeer(pc);
      var dc = pc.createDataChannel("chess-arena-offline", { ordered: true });
      wireChannel(dc, "host");
      var offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIce(pc, 3500);
      if (run !== state.pairRun || state.pc !== pc) return;
      var sdp = pc.localDescription && pc.localDescription.sdp;
      if (!sdpHasCandidate(sdp)) {
        renderPairError("No local network address was found. Connect both devices to the same Wi-Fi or hotspot, then try again.");
        return;
      }
      var code = encodePairingCode({ v: 1, t: "offer", c: hostColor, s: sdp });
      state.phase = "host-offer";
      renderHostOffer(code, hostColor);
    } catch (err) {
      if (run !== state.pairRun) return;
      renderPairError("This browser could not create a local pairing code. Use a current browser and make sure Wi-Fi or hotspot is on.");
    }
  }

  function continueFromPastedOffer() {
    var input = document.getElementById("o1OfferInput");
    var parsed = parsePairingCode(input ? input.value : "");
    if (!parsed || parsed.t !== "offer") {
      setPairError((input && input.value.trim()) ? "That is not a valid host invite code. Ask the host to show the QR code again or copy the full code." : "Scan the host's QR code or paste their invite code first.");
      return;
    }
    beginGuest(parsed.payload);
  }

  async function beginGuest(offerPayload) {
    if (typeof window.RTCPeerConnection !== "function") {
      renderPairError("This browser cannot make a direct device connection. Use a current version of Chrome, Edge, Firefox, or Safari.");
      return;
    }
    var run = cancelPairing();
    state.role = "guest";
    state.phase = "connecting";
    state.hostColor = offerPayload.c;
    state.myColor = otherColor(offerPayload.c);
    renderPairLoading("Building your reply…", "Preparing a private reply code. Keep this screen open.");
    try {
      var pc = createLocalPeer();
      state.pc = pc;
      wirePeer(pc);
      pc.ondatachannel = function (event) {
        if (state.pc !== pc) return;
        wireChannel(event.channel, "guest");
      };
      await pc.setRemoteDescription({ type: "offer", sdp: offerPayload.s });
      var answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIce(pc, 3500);
      if (run !== state.pairRun || state.pc !== pc) return;
      var sdp = pc.localDescription && pc.localDescription.sdp;
      if (!sdpHasCandidate(sdp)) {
        renderPairError("No local network address was found. Connect both devices to the same Wi-Fi or hotspot, then try again.");
        return;
      }
      var code = encodePairingCode({ v: 1, t: "answer", s: sdp });
      state.phase = "guest-answer";
      renderGuestAnswer(code, state.myColor);
    } catch (err) {
      if (run !== state.pairRun) return;
      renderPairError("Could not join that game. The invite code may be damaged. Ask the host to create a new one.");
    }
  }

  async function acceptAnswer(answerPayload) {
    if (state.role !== "host" || state.phase !== "host-offer" || !state.pc) return;
    var pc = state.pc;
    var run = state.pairRun;
    setPairError("");
    state.phase = "connecting";
    setHostInputsDisabled(true);
    setHostWait("Connecting directly to your friend…");
    try {
      await pc.setRemoteDescription({ type: "answer", sdp: answerPayload.s });
    } catch (err) {
      if (run !== state.pairRun || state.pc !== pc) return;
      state.phase = "host-offer";
      if (state.offerCode) renderHostOffer(state.offerCode, state.hostColor);
      setPairError("That reply code did not work. Ask your friend to scan the invite again and show a fresh reply code.");
      return;
    }
    if (run !== state.pairRun || state.pc !== pc) return;
    armConnectTimeout(pc, 20000);
  }

  function connectFromPastedAnswer() {
    if (state.role !== "host" || state.phase !== "host-offer") return;
    var input = document.getElementById("o1AnswerInput");
    var parsed = parsePairingCode(input ? input.value : "");
    if (!parsed || parsed.t !== "answer") {
      setPairError((input && input.value.trim()) ? "That is not a valid reply code. Ask your friend to show the reply QR again." : "Scan your friend's reply QR code or paste their reply code first.");
      return;
    }
    acceptAnswer(parsed.payload);
  }

  function handleChannelOpen() {
    if (!state.pc || !state.dc || state.dc.readyState !== "open") return;
    if (state.phase === "playing" || state.phase === "ended") return;
    clearTimeout(state.connectTimer);
    state.connectTimer = null;
    state.phase = "playing";
    closeScanner();
    closePairModal();
    startFreshGame(false);
  }

  /* ---------------------------------------------------------------------
   * Game state and rendering.
   * ------------------------------------------------------------------- */
  function renderEmptyGame() {
    if (els.board) els.board.innerHTML = "";
    if (els.moves) els.moves.innerHTML = "";
    if (els.status) els.status.textContent = "White to move";
  }

  function showSetupView() {
    if (els.setup) els.setup.classList.remove("off");
    if (els.game) els.game.classList.add("off");
  }

  function startFreshGame(swapColors) {
    if (swapColors) state.hostColor = otherColor(state.hostColor);
    state.myColor = state.role === "host" ? state.hostColor : otherColor(state.hostColor);
    state.game = new Chess();
    state.phase = "playing";
    state.over = false;
    state.flipped = state.myColor === "b";
    state.sel = null;
    state.targets = [];
    state.promo = null;
    state.undoPending = false;
    state.undoPromptOpen = false;
    state.wantMe = false;
    state.wantThem = false;
    state.resultTitle = "";
    state.resultBase = "";
    state.resultNote = "";
    state.resultCanRematch = false;
    state.resultSummary = "";
    clearTimeout(state.connectTimer);
    state.connectTimer = null;
    closeModal(els.resultModal);
    closeModal(els.undoModal);
    closeModal(els.promoModal);
    closePairModal();
    closeScanner();
    setNotice("");
    updateLinkChip("ok");
    if (els.setup) els.setup.classList.add("off");
    if (els.game) els.game.classList.remove("off");
    renderAll();
    try { window.scrollTo({ top: 0, behavior: "auto" }); } catch (err) { /* ignore */ }
  }

  function updateLinkChip(mode) {
    if (!els.linkChip) return;
    if (mode === "warn") {
      els.linkChip.textContent = "⚠️ Reconnecting…";
      els.linkChip.dataset.state = "warn";
    } else {
      els.linkChip.textContent = "📶 Connected locally";
      els.linkChip.dataset.state = "ok";
    }
  }

  function updateStatus() {
    if (!els.status) return;
    if (!state.game) { els.status.textContent = "White to move"; return; }
    if (state.over) { els.status.textContent = state.resultSummary || "Game over"; return; }
    var turn = state.game.turn();
    var text = turn === state.myColor ? "Your move" : "Opponent's move";
    if (state.game.in_check()) text += ", check!";
    els.status.textContent = text;
  }

  function renderPlayers() {
    if (!state.game) return;
    var topColor = state.flipped ? "w" : "b";
    var bottomColor = otherColor(topColor);
    setPlayerRow("Top", topColor, "♟");
    setPlayerRow("Bottom", bottomColor, "♙");
  }

  function setPlayerRow(pos, color, avatar) {
    var you = color === state.myColor;
    var isHost = color === state.hostColor;
    var nameEl = $("o1" + pos + "Name");
    var colorEl = $("o1" + pos + "Color");
    var tagEl = $("o1" + pos + "Tag");
    var avatarEl = $("o1" + pos + "Avatar");
    if (nameEl) nameEl.textContent = you ? "You" : "Opponent";
    if (colorEl) colorEl.textContent = COLOR_NAME[color];
    if (tagEl) tagEl.textContent = isHost ? "Host" : "Guest";
    if (avatarEl) avatarEl.textContent = avatar;
  }

  function renderBoard() {
    if (!els.board || !state.game) return;
    var active = document.activeElement;
    var focusSq = active && active.dataset ? active.dataset.o1Square : null;
    var previous = state.game.history({ verbose: true });
    var lastMove = previous.length ? previous[previous.length - 1] : null;
    els.board.innerHTML = "";
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 64; i++) {
      var n = state.flipped ? 63 - i : i;
      var row = Math.floor(n / 8);
      var file = n % 8;
      var square = FILES[file] + (8 - row);
      var piece = state.game.get(square);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "square " + ((row + file) % 2 ? "dark" : "light");
      btn.dataset.o1Square = square;
      var label = square + (piece ? ", " + (piece.color === "w" ? "white " : "black ") + PIECE_NAME[piece.type] : ", empty");
      btn.setAttribute("aria-label", label);
      if (state.sel === square) btn.classList.add("selected");
      if (state.targets.indexOf(square) !== -1) btn.classList.add(piece ? "capture" : "target");
      if (lastMove && (lastMove.from === square || lastMove.to === square)) btn.classList.add("last");
      if (piece) {
        var glyph = document.createElement("span");
        glyph.className = "piece " + (piece.color === "w" ? "white-piece" : "black-piece");
        glyph.textContent = PIECE_GLYPH[piece.type];
        btn.appendChild(glyph);
      }
      frag.appendChild(btn);
    }
    els.board.appendChild(frag);
    if (focusSq) {
      var again = els.board.querySelector('[data-o1-square="' + focusSq + '"]');
      if (again) {
        try { again.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    }

    if (els.moves) {
      var history = state.game.history();
      els.moves.innerHTML = "";
      for (var j = 0; j < history.length; j += 2) {
        var li = document.createElement("li");
        li.appendChild(document.createTextNode(history[j] + " "));
        var black = document.createElement("span");
        black.className = "black-san";
        black.textContent = history[j + 1] || "";
        li.appendChild(black);
        els.moves.appendChild(li);
      }
      els.moves.scrollTop = els.moves.scrollHeight;
    }
  }

  function hasMoveBy(color) {
    if (!state.game) return false;
    return state.game.history({ verbose: true }).some(function (move) { return move.color === color; });
  }

  function updateControls() {
    var connected = state.phase === "playing" && !!state.game;
    if (els.undoBtn) {
      els.undoBtn.disabled = !connected || state.over || state.undoPending || state.undoPromptOpen || !hasMoveBy(state.myColor);
      els.undoBtn.title = state.undoPending ? "Waiting for your opponent to answer the undo request" : "Ask your opponent to take back your last move";
    }
    if (els.resignBtn) els.resignBtn.disabled = !connected || state.over;
  }

  function renderAll() {
    renderBoard();
    renderPlayers();
    updateStatus();
    updateControls();
  }

  function drawReason() {
    var g = state.game;
    if (!g) return null;
    if (g.in_stalemate()) return "stalemate";
    if (g.insufficient_material()) return "insufficient material";
    if (g.in_threefold_repetition()) return "threefold repetition";
    if (g.in_draw()) return "the fifty-move rule";
    return null;
  }

  function afterMove() {
    if (state.game.in_checkmate()) {
      finishGame(otherColor(state.game.turn()), "checkmate");
      return;
    }
    var reason = drawReason();
    if (reason) {
      finishGame(null, reason);
      return;
    }
    renderAll();
  }

  function finishGame(winnerColor, reason) {
    if (state.over || state.phase !== "playing") return;
    state.over = true;
    state.sel = null;
    state.targets = [];
    state.promo = null;
    state.undoPending = false;
    state.undoPromptOpen = false;
    state.wantMe = false;
    state.wantThem = false;
    closeModal(els.promoModal);
    closeModal(els.undoModal);
    var title = !winnerColor ? "Draw" : winnerColor === state.myColor ? "You win" : "You lose";
    var message = reason ? "by " + reason : "";
    state.resultTitle = title;
    state.resultBase = message;
    state.resultNote = "";
    state.resultCanRematch = true;
    state.resultSummary = (title + " " + message).trim();
    /* Chess Arena groups hook: report Offline 1v1 results for the signed-in account */
    try {
      if (typeof window.ChessArenaOnGameEnd === "function" && window.ChessArena && typeof window.ChessArena.state === "function") {
        var caGroupProfile = window.ChessArena.state().profile;
        if (caGroupProfile) window.ChessArenaOnGameEnd({ result: !winnerColor ? "draw" : winnerColor === state.myColor ? "win" : "loss", playerId: caGroupProfile.id || "", name: caGroupProfile.name, mode: "offline1v1" });
      }
    } catch (err) { /* groups must never break a game */ }
    setNotice("");
    renderAll();
    showResultModal(title, message, true);
  }

  function updateResultModal() {
    if (!els.resultModal) return;
    els.resultTitle.textContent = state.resultTitle || "Game over";
    if (state.resultCanRematch) {
      els.againBtn.classList.remove("off");
      var text = state.resultBase;
      if (state.wantMe) {
        text = (state.resultBase + " Waiting for opponent…").trim();
        els.againBtn.textContent = "Waiting for opponent…";
        els.againBtn.disabled = true;
      } else if (state.wantThem) {
        text = (state.resultBase + " Opponent wants a rematch.").trim();
        els.againBtn.textContent = "Accept rematch";
        els.againBtn.disabled = false;
      } else {
        els.againBtn.textContent = "Play again";
        els.againBtn.disabled = false;
      }
      els.resultMsg.textContent = text;
    } else {
      els.againBtn.classList.add("off");
      els.againBtn.disabled = true;
      els.resultMsg.textContent = resultMessageText();
    }
  }

  function resultMessageText() {
    if (!state.resultNote) return state.resultBase;
    return (state.resultBase ? state.resultBase + ". " : "") + state.resultNote;
  }

  function showResultModal(title, message, canRematch) {
    state.resultCanRematch = !!canRematch;
    els.resultTitle.textContent = title;
    els.resultMsg.textContent = message;
    updateResultModal();
    openModal(els.resultModal);
    setTimeout(function () {
      if (!modalOpen(els.resultModal)) return;
      var target = canRematch && !els.againBtn.classList.contains("off") ? els.againBtn : els.resultLeaveBtn;
      if (target) {
        try { target.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    }, 30);
  }

  function endConnection(title, message) {
    if (state.phase !== "playing") {
      renderPairError(message || "The connection closed before the game started. Try again.");
      return;
    }
    state.pairRun++;
    teardownPeer();
    closePairModal();
    closeScanner();
    closeModal(els.undoModal);
    closeModal(els.promoModal);
    state.phase = "ended";
    state.over = true;
    state.sel = null;
    state.targets = [];
    state.promo = null;
    state.undoPending = false;
    state.undoPromptOpen = false;
    state.wantMe = false;
    state.wantThem = false;
    state.resultTitle = title || "Connection ended";
    state.resultBase = message || "";
    state.resultNote = "";
    state.resultCanRematch = false;
    state.resultSummary = state.resultTitle;
    setNotice("");
    renderAll();
    showResultModal(state.resultTitle, state.resultBase, false);
  }

  function dropRematch(note) {
    if (state.phase !== "playing" || !state.over) return false;
    state.pairRun++;
    teardownPeer();
    closePairModal();
    closeScanner();
    closeModal(els.undoModal);
    closeModal(els.promoModal);
    state.phase = "ended";
    state.sel = null;
    state.targets = [];
    state.promo = null;
    state.undoPending = false;
    state.undoPromptOpen = false;
    state.wantMe = false;
    state.wantThem = false;
    state.resultCanRematch = false;
    state.resultNote = note || "Rematch is not available.";
    if (els.linkChip) {
      els.linkChip.textContent = "⚠️ Connection ended";
      els.linkChip.dataset.state = "warn";
    }
    renderAll();
    updateResultModal();
    return true;
  }

  function resetOfflineSession(notifyPeer) {
    if (notifyPeer && state.dc && state.dc.readyState === "open") {
      try { state.dc.send(JSON.stringify({ t: "leave" })); } catch (err) { /* ignore */ }
    }
    state.pairRun++;
    teardownPeer();
    closePairModal();
    closeScanner();
    closeModal(els.promoModal);
    closeModal(els.undoModal);
    closeModal(els.resultModal);
    state.phase = "idle";
    state.role = null;
    state.hostColor = "w";
    state.myColor = "w";
    state.game = null;
    state.over = true;
    state.flipped = false;
    state.sel = null;
    state.targets = [];
    state.promo = null;
    state.undoPending = false;
    state.undoPromptOpen = false;
    state.wantMe = false;
    state.wantThem = false;
    state.resultTitle = "";
    state.resultBase = "";
    state.resultNote = "";
    state.resultCanRematch = false;
    state.resultSummary = "";
    state.offerCode = "";
    state.answerCode = "";
    setNotice("");
    showSetupView();
    renderEmptyGame();
    updateControls();
  }

  /* ---------------------------------------------------------------------
   * Moves and game messages.
   * ------------------------------------------------------------------- */
  function completePromotion(piece) {
    if (!state.promo) { closeModal(els.promoModal); return; }
    if (!/^[qrbn]$/.test(String(piece))) return;
    var move = { from: state.promo.from, to: state.promo.to, promotion: piece };
    state.promo = null;
    closeModal(els.promoModal);
    makeLocalMove(move);
  }

  function cancelPromotion() {
    state.promo = null;
    closeModal(els.promoModal);
  }

  function makeLocalMove(moveObj) {
    if (!state.game || state.phase !== "playing" || state.over) return false;
    var done = null;
    try { done = state.game.move(moveObj); } catch (err) { done = null; }
    if (!done) return false;
    state.sel = null;
    state.targets = [];
    state.promo = null;
    var message = { t: "move", m: { from: done.from, to: done.to }, ply: state.game.history().length };
    if (done.promotion) message.m.promotion = done.promotion;
    if (!send(message)) {
      try { state.game.undo(); } catch (err) { /* ignore */ }
      setNotice("The move was not sent. Check the connection.", 3500);
      renderAll();
      return false;
    }
    afterMove();
    return true;
  }

  function onBoardClick(event) {
    var target = event.target;
    var btn = target && target.closest ? target.closest("[data-o1-square]") : null;
    if (!btn || !els.board.contains(btn)) return;
    if (state.phase !== "playing" || state.over || state.undoPending || state.undoPromptOpen || !state.game) return;
    if (!state.dc || state.dc.readyState !== "open") return;
    if (state.game.turn() !== state.myColor) return;
    var square = btn.dataset.o1Square;
    if (!square) return;

    if (state.targets.indexOf(square) !== -1) {
      var moving = state.sel ? state.game.get(state.sel) : null;
      if (!moving) return;
      var move = { from: state.sel, to: square };
      if (moving.type === "p" && /[18]$/.test(square)) {
        state.promo = move;
        openModal(els.promoModal);
        var first = els.promoOptions ? els.promoOptions.querySelector("button") : null;
        if (first) {
          try { first.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
        }
        return;
      }
      makeLocalMove(move);
      return;
    }

    var piece = state.game.get(square);
    var mine = piece && piece.color === state.myColor;
    state.sel = mine ? square : null;
    state.targets = mine ? state.game.moves({ square: square, verbose: true }).map(function (m) { return m.to; }) : [];
    renderBoard();
  }

  function onRemoteMove(message) {
    if (state.phase !== "playing" || state.over || !state.game) return;
    if (state.game.turn() === state.myColor) return;
    if (typeof message.ply !== "number" || message.ply !== state.game.history().length + 1) return;
    var raw = message.m;
    if (!raw || typeof raw.from !== "string" || typeof raw.to !== "string") return;
    var move = { from: raw.from, to: raw.to };
    if (raw.promotion !== undefined) {
      if (!/^[qrbn]$/.test(String(raw.promotion))) return;
      move.promotion = raw.promotion;
    }
    var done = null;
    try { done = state.game.move(move); } catch (err) { done = null; }
    if (!done) return;
    state.sel = null;
    state.targets = [];
    afterMove();
  }

  function requestUndo() {
    if (state.phase !== "playing" || state.over || state.undoPending || state.undoPromptOpen) return;
    if (!hasMoveBy(state.myColor)) return;
    if (!send({ t: "undo-ask" })) {
      setNotice("The connection was lost. Undo was not sent.", 3000);
      return;
    }
    state.undoPending = true;
    state.sel = null;
    state.targets = [];
    setNotice("Undo request sent. Waiting for opponent…");
    renderAll();
  }

  function performUndo(requesterColor) {
    if (!state.game) return;
    var moves = state.game.history({ verbose: true });
    var lastIndex = -1;
    for (var i = moves.length - 1; i >= 0; i--) {
      if (moves[i].color === requesterColor) { lastIndex = i; break; }
    }
    if (lastIndex < 0) return;
    var count = moves.length - lastIndex;
    for (var j = 0; j < count; j++) state.game.undo();
    state.sel = null;
    state.targets = [];
    state.promo = null;
    closeModal(els.promoModal);
  }

  function onUndoAsk() {
    if (state.phase !== "playing" || state.over) return;
    if (state.undoPending) {
      send({ t: "undo-busy" });
      return;
    }
    if (state.undoPromptOpen) return;
    if (!hasMoveBy(otherColor(state.myColor))) {
      send({ t: "undo-no" });
      return;
    }
    state.undoPromptOpen = true;
    state.sel = null;
    state.targets = [];
    state.promo = null;
    closeModal(els.promoModal);
    renderBoard();
    openModal(els.undoModal);
    updateControls();
    setTimeout(function () {
      if (state.undoPromptOpen && modalOpen(els.undoModal) && els.undoDecline) {
        try { els.undoDecline.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    }, 30);
  }

  function answerUndo(accept) {
    if (!state.undoPromptOpen) return;
    state.undoPromptOpen = false;
    closeModal(els.undoModal);
    if (accept) {
      if (!send({ t: "undo-yes" })) {
        endConnection("Connection ended", "The connection to your opponent was lost.");
        return;
      }
      performUndo(otherColor(state.myColor));
      state.undoPending = false;
      setNotice("Move taken back.", 2500);
    } else {
      send({ t: "undo-no" });
      setNotice("Undo request declined.", 2500);
    }
    renderAll();
  }

  function onUndoReply(accept) {
    if (!state.undoPending) return;
    state.undoPending = false;
    if (accept) {
      performUndo(state.myColor);
      setNotice("Your last move was taken back.", 2500);
    } else {
      setNotice("Undo request declined.", 2500);
    }
    renderAll();
  }

  function onUndoBusy() {
    if (!state.undoPending) return;
    state.undoPending = false;
    setNotice("Both players asked to undo. Try again.", 3000);
    renderAll();
  }

  function onAgainClick() {
    if (state.phase !== "playing" || !state.over || !state.resultCanRematch || state.wantMe) return;
    if (!state.dc || state.dc.readyState !== "open") {
      state.wantMe = false;
      dropRematch("The connection ended. Rematch is not available.");
      return;
    }
    state.wantMe = true;
    if (!send({ t: "rematch" })) {
      state.wantMe = false;
      dropRematch("The connection ended. Rematch is not available.");
      return;
    }
    if (state.wantThem) startFreshGame(true);
    else updateResultModal();
  }

  function onRemoteRematch() {
    if (state.phase !== "playing" || !state.over) return;
    state.wantThem = true;
    if (state.wantMe) {
      startFreshGame(true);
    } else {
      showResultModal(state.resultTitle, state.resultBase, true);
    }
  }

  function onLocalResign() {
    if (state.phase !== "playing" || state.over) return;
    if (!confirm("Resign this game?")) return;
    if (!send({ t: "resign" })) {
      endConnection("Connection ended", "The connection to your opponent was lost.");
      return;
    }
    finishGame(otherColor(state.myColor), "resignation");
  }

  function handleChannelMessage(raw) {
    if (state.phase !== "playing") return;
    var message;
    try { message = JSON.parse(raw); } catch (err) { return; }
    if (!message || typeof message !== "object") return;
    switch (message.t) {
      case "move":
        onRemoteMove(message);
        break;
      case "undo-ask":
        onUndoAsk();
        break;
      case "undo-yes":
        onUndoReply(true);
        break;
      case "undo-no":
        onUndoReply(false);
        break;
      case "undo-busy":
        onUndoBusy();
        break;
      case "resign":
        if (!state.over) finishGame(state.myColor, "resignation");
        break;
      case "rematch":
        onRemoteRematch();
        break;
      case "leave":
        if (state.over) dropRematch("Opponent left the game. Rematch is not available.");
        else endConnection("Opponent left", "Your opponent left the game.");
        break;
      default:
        break;
    }
  }

  /* ---------------------------------------------------------------------
   * Wiring.
   * ------------------------------------------------------------------- */
  function bindEvents() {
    els.hostBtn.addEventListener("click", hostGame);
    els.hostBtn2.addEventListener("click", hostGame);
    els.joinBtn.addEventListener("click", function () { cancelPairing(); renderJoinEntry(); });
    els.joinBtn2.addEventListener("click", function () { cancelPairing(); renderJoinEntry(); });

    els.board.addEventListener("click", onBoardClick);
    els.undoBtn.addEventListener("click", requestUndo);
    els.flipBtn.addEventListener("click", function () {
      state.flipped = !state.flipped;
      if (state.game) renderAll();
    });
    els.resignBtn.addEventListener("click", onLocalResign);
    els.leaveBtn.addEventListener("click", function () {
      if (state.phase === "playing" && !state.over) {
        if (!confirm("Leave this game? Your opponent will be disconnected.")) return;
      }
      resetOfflineSession(true);
    });

    els.againBtn.addEventListener("click", onAgainClick);
    els.resultLeaveBtn.addEventListener("click", function () { resetOfflineSession(true); });

    els.promoOptions.addEventListener("click", function (event) {
      var btn = event.target && event.target.closest ? event.target.closest("[data-o1-piece]") : null;
      if (btn) completePromotion(btn.dataset.o1Piece);
    });
    els.promoCancel.addEventListener("click", cancelPromotion);
    els.promoModal.addEventListener("click", function (event) {
      if (event.target === els.promoModal) cancelPromotion();
    });

    els.undoAccept.addEventListener("click", function () { answerUndo(true); });
    els.undoDecline.addEventListener("click", function () { answerUndo(false); });

    els.scanClose.addEventListener("click", closeScanner);
    els.scanCancel.addEventListener("click", closeScanner);
    els.scanPickBtn.addEventListener("click", function () { els.scanFile.click(); });
    els.scanFile.addEventListener("change", function () {
      var file = els.scanFile.files && els.scanFile.files[0];
      els.scanFile.value = "";
      if (file) decodeScanImage(file);
    });
    els.scanModal.addEventListener("click", function (event) {
      if (event.target === els.scanModal) closeScanner();
    });

    els.pairDialog.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest("[data-o1-close-pair]")) { cancelPairing(); return; }
      var copyBtn = target.closest("[data-o1-copy]");
      if (copyBtn) { copyFrom(copyBtn.dataset.o1Copy, copyBtn); return; }
      if (target.closest("#o1ScanReplyBtn")) {
        openScanner("Scan reply QR code", "Point the camera at the reply QR code, or choose a QR image.", "answer", function (parsed) {
          acceptAnswer(parsed.payload);
        });
        return;
      }
      if (target.closest("#o1ConnectBtn")) { connectFromPastedAnswer(); return; }
      if (target.closest("#o1ScanHostBtn")) {
        openScanner("Scan host QR code", "Point the camera at the host's QR code, or choose a QR image.", "offer", function (parsed) {
          beginGuest(parsed.payload);
        });
        return;
      }
      if (target.closest("#o1JoinContinueBtn")) { continueFromPastedOffer(); return; }
    });
    els.pairDialog.addEventListener("input", function (event) {
      if (event.target && (event.target.id === "o1AnswerInput" || event.target.id === "o1OfferInput")) setPairError("");
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Tab") {
        var top = topOpenModal();
        if (!top) return;
        var list = focusableIn(top);
        if (!list.length) { event.preventDefault(); return; }
        var active = document.activeElement;
        var idx = list.indexOf(active);
        if (idx === -1) {
          event.preventDefault();
          (event.shiftKey ? list[list.length - 1] : list[0]).focus();
        } else if (!event.shiftKey && idx === list.length - 1) {
          event.preventDefault();
          list[0].focus();
        } else if (event.shiftKey && idx === 0) {
          event.preventDefault();
          list[list.length - 1].focus();
        }
        return;
      }
      if (event.key !== "Escape") return;
      if (modalOpen(els.scanModal)) { event.preventDefault(); closeScanner(); return; }
      if (modalOpen(els.promoModal)) { event.preventDefault(); cancelPromotion(); return; }
      if (modalOpen(els.undoModal)) { event.preventDefault(); answerUndo(false); return; }
      if (modalOpen(els.pairModal)) { event.preventDefault(); cancelPairing(); return; }
    });
    document.addEventListener("focusin", function (event) {
      var top = topOpenModal();
      if (!top || top.contains(event.target)) return;
      var list = focusableIn(top);
      if (list.length) {
        try { list[0].focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    });

    /* Leave guard: runs before Chess Arena's own view-switch listener. */
    document.addEventListener("click", function (event) {
      var viewEl = $("v-offline");
      if (!viewEl || viewEl.classList.contains("off")) return;
      var target = event.target && event.target.closest ? event.target.closest("[data-view],#logo") : null;
      if (!target) return;
      var destination = target.dataset && target.dataset.view ? target.dataset.view : "home";
      if (destination === "offline") return;
      var hasSession = state.phase !== "idle" || anyOfflineModalOpen();
      if (!hasSession) return;
      if (state.phase === "playing" && !state.over) {
        if (!confirm("Leave this offline game? Your opponent will be disconnected.")) {
          event.preventDefault();
          event.stopPropagation();
          if (event.stopImmediatePropagation) event.stopImmediatePropagation();
          return;
        }
      }
      resetOfflineSession(true);
    }, true);

    /* Safety net if another script switches the view without a nav click. */
    var viewEl = $("v-offline");
    if (viewEl && typeof MutationObserver === "function") {
      var observer = new MutationObserver(function () {
        if (viewEl.classList.contains("off") && (state.phase !== "idle" || anyOfflineModalOpen())) {
          resetOfflineSession(true);
        }
      });
      observer.observe(viewEl, { attributes: true, attributeFilter: ["class"] });
    }

    window.addEventListener("pagehide", function () {
      if (state.phase === "playing" && state.dc && state.dc.readyState === "open") {
        try { state.dc.send(JSON.stringify({ t: "leave" })); } catch (err) { /* ignore */ }
      }
      if (state.phase !== "idle" || anyOfflineModalOpen()) resetOfflineSession(false);
    });
  }

  function cacheEls() {
    [
      "v-offline", "o1Setup", "o1Game", "o1HostBtn", "o1JoinBtn", "o1HostBtn2", "o1JoinBtn2",
      "offlineBoard", "o1Moves", "o1Status", "o1Notice", "o1LinkChip",
      "o1TopName", "o1TopColor", "o1TopTag",
      "o1BottomName", "o1BottomColor", "o1BottomTag",
      "o1UndoBtn", "o1FlipBtn", "o1ResignBtn", "o1LeaveBtn",
      "o1PairModal", "o1PairDialog", "o1ScanModal", "o1ScanTitle", "o1ScanHint", "o1ScanError", "o1ScanVideo",
      "o1ScanClose", "o1ScanCancel", "o1ScanPickBtn", "o1ScanFile", "o1PromoModal", "o1PromoOptions", "o1PromoCancel",
      "o1UndoModal", "o1UndoAccept", "o1UndoDecline", "o1ResultModal", "o1ResultTitle", "o1ResultMessage",
      "o1AgainBtn", "o1ResultLeaveBtn"
    ].forEach(function (id) { els[id] = $(id); });
    els.board = els.offlineBoard;
    els.moves = els.o1Moves;
    els.status = els.o1Status;
    els.notice = els.o1Notice;
    els.linkChip = els.o1LinkChip;
    els.setup = els.o1Setup;
    els.game = els.o1Game;
    els.hostBtn = els.o1HostBtn;
    els.hostBtn2 = els.o1HostBtn2;
    els.joinBtn = els.o1JoinBtn;
    els.joinBtn2 = els.o1JoinBtn2;
    els.undoBtn = els.o1UndoBtn;
    els.flipBtn = els.o1FlipBtn;
    els.resignBtn = els.o1ResignBtn;
    els.leaveBtn = els.o1LeaveBtn;
    els.pairModal = els.o1PairModal;
    els.pairDialog = els.o1PairDialog;
    els.scanModal = els.o1ScanModal;
    els.scanClose = els.o1ScanClose;
    els.scanCancel = els.o1ScanCancel;
    els.scanPickBtn = els.o1ScanPickBtn;
    els.scanFile = els.o1ScanFile;
    els.promoModal = els.o1PromoModal;
    els.promoOptions = els.o1PromoOptions;
    els.promoCancel = els.o1PromoCancel;
    els.undoModal = els.o1UndoModal;
    els.undoAccept = els.o1UndoAccept;
    els.undoDecline = els.o1UndoDecline;
    els.resultModal = els.o1ResultModal;
    els.resultTitle = els.o1ResultTitle;
    els.resultMsg = els.o1ResultMessage;
    els.againBtn = els.o1AgainBtn;
    els.resultLeaveBtn = els.o1ResultLeaveBtn;
  }

  function init() {
    if (!window.Chess) {
      console.error("Chess Arena Offline 1v1: chess library is missing.");
      return;
    }
    var nav = $("nav");
    var main = document.querySelector("main");
    if (!nav || !main || !document.body) {
      console.error("Chess Arena Offline 1v1: page layout not found.");
      return;
    }
    if ($("v-offline")) return;

    var style = document.createElement("style");
    style.id = "o1-style";
    style.textContent = CSS;
    document.head.appendChild(style);

    var navBtn = document.createElement("button");
    navBtn.type = "button";
    navBtn.id = "o1NavBtn";
    navBtn.dataset.view = "offline";
    navBtn.textContent = "Offline 1v1";
    var playBtn = nav.querySelector('[data-view="play"]');
    if (playBtn) nav.insertBefore(navBtn, playBtn);
    else nav.appendChild(navBtn);

    main.insertAdjacentHTML("beforeend", VIEW_HTML);
    document.body.insertAdjacentHTML("beforeend", MODALS_HTML);

    cacheEls();
    var missing = Object.keys(els).filter(function (key) { return !els[key]; });
    if (missing.length) {
      console.error("Chess Arena Offline 1v1: missing elements", missing);
      return;
    }
    bindEvents();
    updateControls();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
