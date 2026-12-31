import { readFile, writeFile, copyFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");
const ZIP_NAME = "chess-arena-v5.zip";
const ZIP_URL = `https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/main/${ZIP_NAME}`;

const [chess, qrcode, pako, jsqr, app] = await Promise.all([
  read("src/vendor/chess.min.js"),
  read("src/vendor/qrcode.min.js"),
  read("src/vendor/pako.min.js"),
  read("src/vendor/jsQR.min.js"),
  read("src/offline1v1.src.js")
]);

const banner = `/*!
 * Chess Arena — Offline 1v1 add-on
 * Drop-in file for the Chess Arena Cloudflare Worker static site.
 * Integration: copy this file next to script.js, then add
 *   <script src="offline1v1.js"></script>
 * in index.html before or after <script src="script.js"></script>.
 * Placing it before script.js also makes the bundled chess.js fallback
 * available before the site's Chess check, so the page still starts if
 * the existing chess.js CDN request fails.
 *
 * Bundled third-party libraries (see THIRD_PARTY_NOTICES.md):
 *   chess.js 0.10.3 (BSD-2-Clause)       https://github.com/jhlywa/chess.js
 *   qrcodejs 1.0.0 (MIT)                 https://github.com/davidshimjs/qrcodejs
 *   pako 2.1.0 (MIT AND Zlib)            https://github.com/nodeca/pako
 *   jsQR 1.4.0 (Apache-2.0)              https://github.com/cozmo/jsQR
 *
 * Add-on code is in the final section. It makes no network requests.
 */`;

const sections = [
  banner,
  "/* ===== chess.js 0.10.3 — BSD-2-Clause — bundled fallback and rules engine ===== */",
  chess.trim(),
  "",
  "/* ===== qrcodejs 1.0.0 — MIT — offline QR generation ===== */",
  qrcode.trim(),
  "",
  "/* ===== pako 2.1.0 — MIT AND Zlib — pairing-code compression ===== */",
  pako.trim(),
  "",
  "/* ===== jsQR 1.4.0 — Apache-2.0 — offline QR scanning ===== */",
  jsqr.trim(),
  "",
  "/* ===== Chess Arena Offline 1v1 add-on ===== */",
  app.trim(),
  ""
];

const outFile = path.join(root, "offline1v1.js");
await writeFile(outFile, sections.join("\n"), "utf8");
const bundle = await readFile(outFile);
const bundleHash = createHash("sha256").update(bundle).digest("hex");
console.log(`Built offline1v1.js (${bundle.length} bytes, sha256 ${bundleHash})`);

// Ready-to-import static site files for the Cloudflare Worker.
const siteDir = path.join(root, "site");
const siteBundle = path.join(siteDir, "offline1v1.js");
await copyFile(outFile, siteBundle);

// Stockfish 19 Lite (WASM) engine for move calculation. Source copies live in src/engine.
const ENGINE_SHA256 = {
  "stockfish-19-lite-single.js": "2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c",
  "stockfish-19-lite-single.wasm": "ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de"
};
for (const [name, expected] of Object.entries(ENGINE_SHA256)) {
  const data = await readFile(path.join(root, "src/engine", name));
  const hash = createHash("sha256").update(data).digest("hex");
  if (hash !== expected) throw new Error(`src/engine/${name} does not match the expected Stockfish 19 Lite build`);
  await writeFile(path.join(siteDir, name), data);
}

// Stockfish is GPLv3: ship the license text and source pointer next to the engine files in the zip.
const copying = (await read("src/engine/COPYING.txt")).replace(/\r\n/g, "\n").trimEnd();
const engineNotices = [
  "Chess Arena - third-party notices",
  "",
  "The Stockfish move calculation uses the Stockfish 19 Lite WebAssembly build:",
  "  stockfish-19-lite-single.js",
  "  stockfish-19-lite-single.wasm",
  "",
  "Source: https://github.com/nmrugg/stockfish.js (release v19.0.2, unmodified builds)",
  "Upstream Stockfish: https://stockfishchess.org/ and https://github.com/official-stockfish/Stockfish",
  "License: GNU General Public License, version 3 (GPL-3.0).",
  "The full license text follows. It is also in src/engine/COPYING.txt.",
  "",
  "----------------------------------------------------------------------",
  "",
  copying,
  ""
].join("\n");
await writeFile(path.join(siteDir, "THIRD_PARTY_NOTICES.txt"), engineNotices, "utf8");

const SITE_FILES = [
  "index.html", "offline1v1.js", "style.css", "style (2).css", "bot.js", "script.js",
  "accounts.js", "admin-addon.js", "groups.js", "moderation.js",
  ...Object.keys(ENGINE_SHA256), "THIRD_PARTY_NOTICES.txt",
  "admin/index.html", "admin/admin.js", "admin/admin.css"
];
const indexHtml = await readFile(path.join(siteDir, "index.html"), "utf8");
for (const script of ["offline1v1.js", "accounts.js", "admin-addon.js", "groups.js"]) {
  if (!indexHtml.includes(`<script src="${script}"></script>`)) {
    throw new Error(`site/index.html is missing the ${script} script tag`);
  }
}
if (!indexHtml.includes('id="coachCards"')) {
  throw new Error("site/index.html is missing the #coachCards container");
}
// Stockfish is only for the opponent's moves; the game UI, hints, feedback and review stay as on the live site.
const siteScript = await readFile(path.join(siteDir, "script.js"), "utf8");
if (!siteScript.includes('const STOCKFISH_SRC = "stockfish-19-lite-single.js"') || !siteScript.includes("async function botPick(")) {
  throw new Error("site/script.js is missing the Stockfish move calculation for the bot");
}
// Coach games set Stockfish Skill Level to match the chosen coach; other bots use level 20.
if (!siteScript.includes('w.postMessage("setoption name Skill Level value " + skillLevel)') || !siteScript.includes("skill: Math.max(0, Math.min(20, Math.round(typeof b.skill === \"number\" ? b.skill : 20)))")) {
  throw new Error("site/script.js is missing the Stockfish Skill Level setting for coaches");
}
// Coach feedback runs after the move with a small budget; the bot turn always ends, and a Stockfish
// failure falls back to a shallow, capped search so a long coach game can never lock the board.
for (const marker of [
  "function coachFeedback(move, beforeFen, id)",
  "setTimeout(() => { try { coachFeedback(move, beforeFen, id); } catch (e) {} }, 150)",
  "function clearStaleBotWait()",
  "seq !== botSeq",
  "list = analyse(depth, 1500)",
  "timeout: 8000"
]) {
  if (!siteScript.includes(marker)) throw new Error(`site/script.js is missing the coach freeze guard: ${marker}`);
}
const botScript = await readFile(path.join(siteDir, "bot.js"), "utf8");
const COACH_SKILLS = { jasmin: 0, Vayu: 3, nova: 6, teo: 9, oz: 12, Fries: 14, gir: 17, "coach-magnus": 20 };
for (const [id, level] of Object.entries(COACH_SKILLS)) {
  const row = botScript.split(/\r?\n/).find(line => line.includes(`id: "${id}"`));
  if (!row || !row.includes("coach: 1") || !row.includes(`skill: ${level},`)) {
    throw new Error(`site/bot.js coach ${id} must set Stockfish skill: ${level}`);
  }
}
// Online 1v1 (quick match + private invite) uses the lobby Worker; Offline 1v1 and Groups stay in the same zip.
const LOBBY_BACKEND = "https://chess-arena-lobby.arnavjug-04f.workers.dev";
if (!indexHtml.includes(`window.CHESS_ARENA_BACKEND = "${LOBBY_BACKEND}"`)) {
  throw new Error("site/index.html must point CHESS_ARENA_BACKEND at the online 1v1 lobby Worker");
}
for (const marker of ["id=\"findOpponentBtn\"", "id=\"hostBtn\"", "function relayConnection(", "function online(", "window.ChessArenaOnGameEnd"]) {
  if (!siteScript.includes(marker)) throw new Error(`site/script.js is missing the online 1v1 marker ${marker}`);
}
// Same-device two-player games turn each side's pieces to face the player on that side.
if (!siteScript.includes("pieceImage(p.type, p.color, faceTop)") || !siteScript.includes('mode === "two" && p && p.color === (flipped ? "w" : "b")')) {
  throw new Error("site/script.js is missing the same-device piece orientation");
}
const siteCss = await readFile(path.join(siteDir, "style (2).css"), "utf8");
if (!siteCss.includes("#board .piece.face-top { rotate: 180deg; }")) {
  throw new Error("site/style (2).css is missing the same-device piece rotation rule");
}
if (!siteScript.includes("{ translate: `${start.left - end.left}px ${start.top - end.top}px` }")) {
  throw new Error("site/script.js piece slide must use the individual translate property");
}
const sharedCss = await readFile(path.join(siteDir, "style.css"), "utf8");
if (!sharedCss.includes("@keyframes mate-strike{0%{translate:var(--strike-x) var(--strike-y);scale:.86;") || sharedCss.includes("@keyframes mate-strike{0%{transform:")) {
  throw new Error("site/style.css mate-strike must use the individual translate and scale properties");
}
const offlineTagAt = indexHtml.indexOf('<script src="offline1v1.js"></script>');
const mainScriptAt = indexHtml.indexOf('<script src="script.js');
if (offlineTagAt < 0 || mainScriptAt < 0 || offlineTagAt > mainScriptAt) {
  throw new Error("site/index.html must load offline1v1.js before script.js so Offline 1v1 stays available");
}
if (/\b(judgeMove|coachVerdict|VERDICT_NAMES|localJudge)\b/.test(siteScript)) {
  throw new Error("site/script.js must use Stockfish only for the opponent's moves");
}
const adminHtml = await readFile(path.join(siteDir, "admin/index.html"), "utf8");
if (!adminHtml.includes('<script src="admin.js"></script>')) {
  throw new Error("site/admin/index.html is missing the admin.js script tag");
}
const readme = await read("README.md");
if (!readme.includes(ZIP_URL) || !readme.includes(`\`${ZIP_NAME}\``)) {
  throw new Error(`README.md must link to and name ${ZIP_NAME}`);
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Fixed timestamp keeps the zip byte-for-byte reproducible (2026-12-28 00:00 UTC).
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 28;

function makeZip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(0x0314, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(DOS_TIME, 12);
    cd.writeUInt16LE(DOS_DATE, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(body.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    cd.writeUInt32LE(offset, 42);

    parts.push(local, nameBuf, body);
    central.push(cd, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }

  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...parts, centralBuf, eocd]);
}

const entries = [];
for (const name of SITE_FILES) {
  entries.push({ name, data: await readFile(path.join(siteDir, name)) });
}
const zipFile = path.join(root, ZIP_NAME);
const zip = makeZip(entries);
await writeFile(zipFile, zip);
const zipInfo = await stat(zipFile);
console.log(`Copied offline1v1.js to site/offline1v1.js`);
console.log(`Built ${ZIP_NAME} (${zipInfo.size} bytes, ${SITE_FILES.length} files)`);
