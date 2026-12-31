import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

// One-time update: in same-device two-player games, pieces turn to face the
// player sitting on their side. The workflow removes this helper after use.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = buf => createHash("sha256").update(buf).digest("hex");
const read = file => readFile(path.join(root, file), "utf8");
const write = (file, data) => writeFile(path.join(root, file), data, "utf8");

function replaceOnce(source, search, replacement, label) {
  const first = source.indexOf(search);
  if (first < 0 || source.indexOf(search, first + 1) !== -1) throw new Error("Patch anchor is not unique: " + label);
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

// 1. site/script.js: pieceImage() gets an optional face-top class; render() sets it for same-device games.
let js = await read("site/script.js");
js = replaceOnce(js,
  [
    "function pieceImage(type, color) {",
    "  const piece = `${color}${type}`;",
    "  const src = `https://images.chesscomfiles.com/chess-themes/pieces/neo/300/${piece}.png`;",
    "  return `<img class=\"piece ${color === \"w\" ? \"white-piece\" : \"black-piece\"}\" src=\"${src}\" alt=\"\" aria-hidden=\"true\" draggable=\"false\" decoding=\"async\">`;",
    "}"
  ].join("\n"),
  [
    "function pieceImage(type, color, faceTop = false) {",
    "  const piece = `${color}${type}`;",
    "  const src = `https://images.chesscomfiles.com/chess-themes/pieces/neo/300/${piece}.png`;",
    "  return `<img class=\"piece ${color === \"w\" ? \"white-piece\" : \"black-piece\"}${faceTop ? \" face-top\" : \"\"}\" src=\"${src}\" alt=\"\" aria-hidden=\"true\" draggable=\"false\" decoding=\"async\">`;",
    "}"
  ].join("\n"),
  "pieceImage");
js = replaceOnce(js,
  [
    "    if (prev && (prev.from === sq || prev.to === sq)) el.classList.add(\"last\");",
    "    if (p) el.innerHTML = pieceImage(p.type, p.color);",
    "    board.append(el);"
  ].join("\n"),
  [
    "    if (prev && (prev.from === sq || prev.to === sq)) el.classList.add(\"last\");",
    "    // Same-device two-player games: each side's pieces face the player sitting on that side.",
    "    const faceTop = mode === \"two\" && p && p.color === (flipped ? \"w\" : \"b\");",
    "    if (p) el.innerHTML = pieceImage(p.type, p.color, faceTop);",
    "    board.append(el);"
  ].join("\n"),
  "render loop");

// 2. site/style (2).css: rotate pieces on the top side of a same-device board.
let css = await read("site/style (2).css");
css = replaceOnce(css,
  [
    ".piece {",
    "  filter: drop-shadow(0 2px 2px rgba(0,0,0,.38));",
    "  display: block;",
    "  object-fit: contain;",
    "  user-select: none;",
    "}"
  ].join("\n"),
  [
    ".piece {",
    "  filter: drop-shadow(0 2px 2px rgba(0,0,0,.38));",
    "  display: block;",
    "  object-fit: contain;",
    "  user-select: none;",
    "}",
    "/* Same-device two-player games: pieces on the top side face the player across the device.",
    "   Uses the individual rotate property so slide/mate transforms still combine with it. */",
    "#board .piece.face-top { rotate: 180deg; }"
  ].join("\n"),
  "piece css");

// 3. README.md: document same-device play.
let readme = await read("README.md");
readme = replaceOnce(readme,
  "## Offline 1v1\n",
  [
    "## Same-device play",
    "",
    "In **Play**, choose **Two players · Same device** to play with someone on the same",
    "screen. In this mode, the White pieces face the White player and the Black",
    "pieces face the Black player. The **Flip board** button changes which side is at",
    "the bottom, and the pieces turn with their side. Bot, online and Offline 1v1",
    "games do not flip pieces.",
    "",
    "## Offline 1v1",
    ""
  ].join("\n"),
  "README section");

// 4. scripts/build.mjs: guard the new feature in the zip build.
let build = await read("scripts/build.mjs");
build = replaceOnce(build,
  [
    "for (const marker of [\"id=\\\"findOpponentBtn\\\"\", \"id=\\\"hostBtn\\\"\", \"function relayConnection(\", \"function online(\", \"window.ChessArenaOnGameEnd\"]) {",
    "  if (!siteScript.includes(marker)) throw new Error(`site/script.js is missing the online 1v1 marker ${marker}`);",
    "}"
  ].join("\n"),
  [
    "for (const marker of [\"id=\\\"findOpponentBtn\\\"\", \"id=\\\"hostBtn\\\"\", \"function relayConnection(\", \"function online(\", \"window.ChessArenaOnGameEnd\"]) {",
    "  if (!siteScript.includes(marker)) throw new Error(`site/script.js is missing the online 1v1 marker ${marker}`);",
    "}",
    "// Same-device two-player games turn each side's pieces to face the player on that side.",
    "if (!siteScript.includes(\"pieceImage(p.type, p.color, faceTop)\") || !siteScript.includes('mode === \"two\" && p && p.color === (flipped ? \"w\" : \"b\")')) {",
    "  throw new Error(\"site/script.js is missing the same-device piece orientation\");",
    "}",
    "const siteCss = await readFile(path.join(siteDir, \"style (2).css\"), \"utf8\");",
    "if (!siteCss.includes(\"#board .piece.face-top { rotate: 180deg; }\")) {",
    "  throw new Error(\"site/style (2).css is missing the same-device piece rotation rule\");",
    "}"
  ].join("\n"),
  "build checks");

const expected = {
  "site/script.js": "f23e74075e616ce929ad4a78a36d3de9f98318746b400cd1d0f1096e3f590b0d",
  "site/style (2).css": "9662e4343bfeab8c4c091d2686db11f5a294a70144dc2b534dc2516717b4eac7",
  "README.md": "651c6737ce71a4415af1efee1718cd96d9a5e4b335df9f1fbc5a556256c7c592",
  "scripts/build.mjs": "714d206bef99b0caf32d9fc0c0ceb4c8c72de822a8d63c7599d6bd6ecdd8d9df"
};
for (const [file, data] of [["site/script.js", js], ["site/style (2).css", css], ["README.md", readme], ["scripts/build.mjs", build]]) {
  const got = sha256(Buffer.from(data));
  if (got !== expected[file]) throw new Error(`${file} did not match the tested same-device build (${got})`);
  await write(file, data);
  console.log(`Updated ${file} (${got})`);
}
