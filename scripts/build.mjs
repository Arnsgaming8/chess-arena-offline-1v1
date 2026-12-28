import { readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");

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
const info = await stat(outFile);
console.log(`Built offline1v1.js (${info.size} bytes)`);
