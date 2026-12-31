import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

// One-time v5 migration: keeps the v4 Stockfish block and signed-in account CSS,
// merges them into the live online-1v1 frontend, and adds the Groups hook and
// online rematch / disconnect fixes. The workflow removes this file after use.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = "https://chessarena.adipatel03.workers.dev";
const sha256 = buf => createHash("sha256").update(buf).digest("hex");

async function fetchText(url, expectedSha) {
  const res = await fetch(url, { headers: { "Cache-Control": "no-cache" } });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha256(buf);
  if (expectedSha && got !== expectedSha) throw new Error(`Live file changed: ${url} (sha256 ${got}); update the v5 patch`);
  return buf.toString("utf8");
}

// 1. Read the reusable pieces from the v4 files that are still in the repo.
const oldScript = (await readFile(path.join(root, "site/script.js"), "utf8")).replace(/\r\n/g, "\n");
const stockStart = oldScript.indexOf("/* ---------- Stockfish move calculation");
const stockEnd = oldScript.indexOf("function play(move) {");
if (stockStart < 0 || stockEnd < stockStart) throw new Error("v4 site/script.js has no Stockfish block");
const stockBlock = oldScript.slice(stockStart, stockEnd);
for (const marker of ["const STOCKFISH_SRC", "async function botPick(", "function botTurn()"]) {
  if (!stockBlock.includes(marker)) throw new Error("Stockfish block is incomplete: " + marker);
}
const oldCss = (await readFile(path.join(root, "site/style (2).css"), "utf8")).replace(/\r\n/g, "\n");
const acctStart = oldCss.indexOf("/* Signed-in account button (avatar + name)");
if (acctStart < 0) throw new Error("v4 site/style (2).css has no account button block");
const accountCss = oldCss.slice(acctStart).trim() + "\n";

// 2. Fetch the current live frontend and check it is the snapshot this patch was tested against.
const LIVE_SCRIPT_SHA = "f3a5ad55656ae338c1f24b339d65bd655cc1290487f682200a47b6e7f4dfbddd";
const LIVE_CSS_SHA = "a1b0cfcb9eb70be677d43cfc4d0861eaf0bec366b1c0b2950b018f8d9cd8a16a";
let js = (await fetchText(`${LIVE}/script.js`, LIVE_SCRIPT_SHA)).replace(/\r\n/g, "\n");
let css = (await fetchText(`${LIVE}/style%20(2).css`, LIVE_CSS_SHA)).replace(/\r\n/g, "\n");

// 3. Put the Stockfish move calculation in place of the live built-in botTurn.
const botStart = js.indexOf("function botTurn() {");
const botEnd = js.indexOf("function play(move) {");
if (botStart < 0 || botEnd < botStart || js.indexOf("function botTurn() {", botStart + 1) !== -1) {
  throw new Error("Could not find the live botTurn block");
}
js = js.slice(0, botStart) + stockBlock + js.slice(botEnd);

function replaceOnce(source, search, replacement, label) {
  const first = source.indexOf(search);
  if (first < 0 || source.indexOf(search, first + 1) !== -1) throw new Error("Patch anchor is not unique: " + label);
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

// 4. Groups hook and the end-of-game signal used by online rematch.
js = replaceOnce(js,
  [
    "    p.games = p.games.slice(0, 20); save();",
    "  }",
    "  $(\"#gameStatus\").textContent = `${title} ${how}`;"
  ].join("\n"),
  [
    "    p.games = p.games.slice(0, 20); save();",
    "    /* Chess Arena groups hook: tell groups.js about finished online games only */",
    "    if (mode === \"online\" && p.id && typeof window.ChessArenaOnGameEnd === \"function\") { try { window.ChessArenaOnGameEnd({ result: !winner ? \"draw\" : score === 1 ? \"win\" : \"loss\", playerId: p.id, name: p.name, mode }); } catch (err) {} }",
    "  }",
    "  if (mode === \"online\") conn?.send({ ended: true });",
    "  $(\"#gameStatus\").textContent = `${title} ${how}`;"
  ].join("\n"),
  "finish hook");

// 5. Rematch check used conn.open, but relayConnection exposes isOpen.
js = replaceOnce(js,
  "  if (!conn?.open) { $(\"#resultModal\").classList.add(\"off\"); return show(\"play\"); }",
  "  if (!conn?.isOpen) { $(\"#resultModal\").classList.add(\"off\"); return show(\"play\"); }",
  "rematch guard");

// 6. A disconnect now awards the game to the player who is still connected.
js = replaceOnce(js,
  [
    "  c.on(\"close\", () => {",
    "    if (conn !== c || over) return;",
    "    over = true; stop(); render(); $(\"#gameStatus\").textContent = \"Opponent disconnected\";",
    "  });"
  ].join("\n"),
  [
    "  c.on(\"close\", () => {",
    "    if (conn !== c || over) return;",
    "    if (!opp) { over = true; stop(); hangUp(); return; }",
    "    finish(human, \"by disconnect\"); render(); hangUp();",
    "  });"
  ].join("\n"),
  "disconnect handler");

// 7. Online games are no longer only QR games.
js = replaceOnce(js,
  "alert(\"This works after a QR game with a logged-in player.\")",
  "alert(\"This works after an online game with a logged-in player.\")",
  "friend alert text");

// 8. Append the lobby button polish and the signed-in account button styles.
if (css.includes("#accountBtn")) throw new Error("Live CSS already has #accountBtn rules; check before appending");
const extraCss = [
  "",
  "/* Online 1v1 lobby buttons (Find an online opponent / Create a private invite). */",
  "#v-play #findOpponentBtn,",
  "#v-play #hostBtn {",
  "  min-height: 44px;",
  "  border-radius: 11px;",
  "  font-size: .84rem;",
  "  font-weight: 760;",
  "}",
  "#v-play #hostBtn { margin-top: 10px; }",
  "",
  ""
].join("\n") + accountCss;
css = css.trimEnd() + "\n\n" + extraCss;

await writeFile(path.join(root, "site/script.js"), js, "utf8");
await writeFile(path.join(root, "site/style (2).css"), css, "utf8");
const scriptSha = sha256(Buffer.from(js));
const cssSha = sha256(Buffer.from(css));
console.log(`Applied v5 frontend patches (script.js ${scriptSha}, style (2).css ${cssSha})`);
if (scriptSha !== "c6ea41fd874b47a3aaac504202c413ef15660a75bc15fdcca9cc34c8ec77373c" ||
    cssSha !== "acb3b3d2f683edf5c6c037a33437dee6be0f8fde039e49e914a3b19e3fe98cbf") {
  throw new Error("Patched files do not match the tested v5 build");
}
