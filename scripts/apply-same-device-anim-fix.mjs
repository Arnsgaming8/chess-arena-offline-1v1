import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

// One-time update: keep piece slide and checkmate strike animations in screen
// coordinates when a same-device piece also has rotate: 180deg. The workflow
// removes this helper after use.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = buf => createHash("sha256").update(buf).digest("hex");
const read = file => readFile(path.join(root, file), "utf8");
const write = (file, data) => writeFile(path.join(root, file), data, "utf8");

function replaceOnce(source, search, replacement, label) {
  const first = source.indexOf(search);
  if (first < 0 || source.indexOf(search, first + 1) !== -1) throw new Error("Patch anchor is not unique: " + label);
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

// 1. site/script.js: slide with the individual translate property.
let js = await read("site/script.js");
js = replaceOnce(js,
  [
    "    piece.animate([",
    "      { transform: `translate3d(${start.left - end.left}px, ${start.top - end.top}px, 0)` },",
    "      { transform: \"translate3d(0, 0, 0)\" }",
    "    ], { duration: 180, easing: \"cubic-bezier(.2,.75,.25,1)\" });"
  ].join("\n"),
  [
    "    // Use the individual translate property: the separate rotate on .face-top pieces does not rotate this offset.",
    "    piece.animate([",
    "      { translate: `${start.left - end.left}px ${start.top - end.top}px` },",
    "      { translate: \"0px 0px\" }",
    "    ], { duration: 180, easing: \"cubic-bezier(.2,.75,.25,1)\" });"
  ].join("\n"),
  "piece slide");

// 2. site/style.css: mate-strike uses individual translate and scale.
let shared = await read("site/style.css");
shared = replaceOnce(shared,
  "@keyframes mate-strike{0%{transform:translate(var(--strike-x),var(--strike-y)) scale(.86);filter:drop-shadow(0 1px 1px #0005)}38%{transform:translate(0,-12%) scale(1.18);filter:drop-shadow(0 12px 7px #0009) drop-shadow(0 0 18px #fff)}56%{transform:translate(0,2%) scale(.97)}72%{transform:translate(0,-4%) scale(1.06)}100%{transform:translate(0,0) scale(1);filter:drop-shadow(0 3px 4px #0008) drop-shadow(0 0 12px #fff9)}}",
  "@keyframes mate-strike{0%{translate:var(--strike-x) var(--strike-y);scale:.86;filter:drop-shadow(0 1px 1px #0005)}38%{translate:0 -12%;scale:1.18;filter:drop-shadow(0 12px 7px #0009) drop-shadow(0 0 18px #fff)}56%{translate:0 2%;scale:.97}72%{translate:0 -4%;scale:1.06}100%{translate:0 0;scale:1;filter:drop-shadow(0 3px 4px #0008) drop-shadow(0 0 12px #fff9)}}",
  "mate-strike");

// 3. scripts/build.mjs: guard the translate-based slide and strike.
let build = await read("scripts/build.mjs");
build = replaceOnce(build,
  [
    "const siteCss = await readFile(path.join(siteDir, \"style (2).css\"), \"utf8\");",
    "if (!siteCss.includes(\"#board .piece.face-top { rotate: 180deg; }\")) {",
    "  throw new Error(\"site/style (2).css is missing the same-device piece rotation rule\");",
    "}"
  ].join("\n"),
  [
    "const siteCss = await readFile(path.join(siteDir, \"style (2).css\"), \"utf8\");",
    "if (!siteCss.includes(\"#board .piece.face-top { rotate: 180deg; }\")) {",
    "  throw new Error(\"site/style (2).css is missing the same-device piece rotation rule\");",
    "}",
    "if (!siteScript.includes(\"{ translate: `${start.left - end.left}px ${start.top - end.top}px` }\")) {",
    "  throw new Error(\"site/script.js piece slide must use the individual translate property\");",
    "}",
    "const sharedCss = await readFile(path.join(siteDir, \"style.css\"), \"utf8\");",
    "if (!sharedCss.includes(\"@keyframes mate-strike{0%{translate:var(--strike-x) var(--strike-y);scale:.86;\") || sharedCss.includes(\"@keyframes mate-strike{0%{transform:\")) {",
    "  throw new Error(\"site/style.css mate-strike must use the individual translate and scale properties\");",
    "}"
  ].join("\n"),
  "build checks");

const expected = {
  "site/script.js": "f4e011c48c985f439de65ec527324b52c65e34a1454f430b87ef4b2c0d5a6c6b",
  "site/style.css": "4053c3e02e72b9134b180ddfcba12f8e988f50936ebdda5adecae85c1ba91491",
  "scripts/build.mjs": "031096cb7fe20ccc92d33a60d57e87043a068f4b65853dbdcf337f25cd5cf5d1"
};
for (const [file, data] of [["site/script.js", js], ["site/style.css", shared], ["scripts/build.mjs", build]]) {
  const got = sha256(Buffer.from(data));
  if (got !== expected[file]) throw new Error(`${file} did not match the tested animation fix (${got})`);
  await write(file, data);
  console.log(`Updated ${file} (${got})`);
}
