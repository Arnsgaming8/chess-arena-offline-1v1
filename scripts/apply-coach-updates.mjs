import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

// One-time update: coach Stockfish Skill Levels, non-blocking coach feedback, and
// freeze guards for bot turns. The workflow removes this helper after use.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = file => readFile(path.join(root, file), "utf8");
const write = (file, data) => writeFile(path.join(root, file), data, "utf8");
const sha256 = buf => createHash("sha256").update(buf).digest("hex");
function replaceOnce(source, search, replacement, label) {
  const first = source.indexOf(search);
  if (first < 0 || source.indexOf(search, first + 1) !== -1) throw new Error("Patch anchor is not unique: " + label);
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

// 1. site/script.js: coach Skill Level, deferred coach feedback, capped fallback, bot-turn guards.
const SCRIPT_DATA =
  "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";
let script = await read("site/script.js");
for (const edit of JSON.parse(gunzipSync(Buffer.from(SCRIPT_DATA, "base64")).toString("utf8"))) {
  script = replaceOnce(script, edit.old, edit.new, "site/script.js");
}

// 2. site/bot.js: add a Stockfish Skill Level to each coach (0 = weakest, 20 = full strength).
let bot = await read("site/bot.js");
const skillComment = "// skill: Stockfish Skill Level for coaches (0 = weakest, 20 = full strength); non-coach bots use 20";
if (!bot.includes("// skill: Stockfish Skill Level for coaches")) {
  const line = "// blunder: chance of a random move (0 to 1) | talk: chats during play | coach: rates your moves";
  const at = bot.indexOf(line);
  if (at < 0) throw new Error("site/bot.js missing the settings comment");
  const end = bot.indexOf("\n", at) + 1;
  bot = bot.slice(0, end) + skillComment + "\r\n" + bot.slice(end);
}
const COACH_SKILLS = { jasmin: 0, Vayu: 3, nova: 6, teo: 9, oz: 12, Fries: 14, gir: 17, "coach-magnus": 20 };
for (const [id, level] of Object.entries(COACH_SKILLS)) {
  const at = bot.indexOf(`id: "${id}"`);
  if (at < 0) throw new Error(`site/bot.js missing coach ${id}`);
  const end = bot.indexOf("\r\n", at);
  const line = bot.slice(at, end < 0 ? undefined : end);
  if (!line.includes("coach: 1, L: coach(")) throw new Error(`site/bot.js coach ${id} already changed or malformed`);
  bot = bot.slice(0, at) + line.replace("coach: 1, L: coach(", `coach: 1, skill: ${level}, L: coach(`) + bot.slice(end < 0 ? undefined : end);
}

// 3. README.md: document coach Skill Levels and the quick fallback.
let readme = await read("README.md");
readme = replaceOnce(readme,
  "The opponent's moves in bot games are calculated by Stockfish 19 Lite\n(WebAssembly) in the browser. Stockfish only calculates moves: the game screen,\n",
  "The opponent's moves in bot games are calculated by Stockfish 19 Lite\n(WebAssembly) in the browser. Coach games also set Stockfish's **Skill Level**\nfor the chosen coach: Coach Jasmin 0, Coach Vayu 3, Coach Nova 6, Coach Teo 9,\nCoach Oz 12, Coach Fries 14, Coach Gir 17 and Coach Magnus 20. Stronger coaches\nuse a higher level. Other bots use level 20 (full strength). Stockfish only\ncalculates moves: the game screen,\n",
  "README skill paragraph");
readme = replaceOnce(readme,
  "start, or if it stops answering, the opponent's move falls back to the built-in\nchess engine.\n",
  "start, or if it stops answering, the opponent's move falls back to the built-in\nchess engine. That fallback is a quick, capped search and does not use the\ncoach's Stockfish Skill Level; reload the page to try Stockfish again.\n",
  "README fallback paragraph");

// 4. scripts/build.mjs: guard the coach Skill Levels and the freeze fixes in the zip build.
let build = await read("scripts/build.mjs");
build = replaceOnce(build,
  "  throw new Error(\"site/script.js is missing the Stockfish move calculation for the bot\");\n}\n",
  "  throw new Error(\"site/script.js is missing the Stockfish move calculation for the bot\");\n}\n" +
  "// Coach games set Stockfish Skill Level to match the chosen coach; other bots use level 20.\n" +
  "if (!siteScript.includes('w.postMessage(\"setoption name Skill Level value \" + skillLevel)') || !siteScript.includes(\"skill: Math.max(0, Math.min(20, Math.round(typeof b.skill === \\\"number\\\" ? b.skill : 20)))\")) {\n" +
  "  throw new Error(\"site/script.js is missing the Stockfish Skill Level setting for coaches\");\n" +
  "}\n" +
  "// Coach feedback runs after the move with a small budget; the bot turn always ends, and a Stockfish\n" +
  "// failure falls back to a shallow, capped search so a long coach game can never lock the board.\n" +
  "for (const marker of [\n" +
  "  \"function coachFeedback(move, beforeFen, id)\",\n" +
  "  \"setTimeout(() => { try { coachFeedback(move, beforeFen, id); } catch (e) {} }, 150)\",\n" +
  "  \"function clearStaleBotWait()\",\n" +
  "  \"seq !== botSeq\",\n" +
  "  \"list = analyse(depth, 1500)\",\n" +
  "  \"timeout: 8000\"\n" +
  "]) {\n" +
  "  if (!siteScript.includes(marker)) throw new Error(`site/script.js is missing the coach freeze guard: ${marker}`);\n" +
  "}\n" +
  "const botScript = await readFile(path.join(siteDir, \"bot.js\"), \"utf8\");\n" +
  "const COACH_SKILLS = { jasmin: 0, Vayu: 3, nova: 6, teo: 9, oz: 12, Fries: 14, gir: 17, \"coach-magnus\": 20 };\n" +
  "for (const [id, level] of Object.entries(COACH_SKILLS)) {\n" +
  "  const row = botScript.split(/\\r?\\n/).find(line => line.includes(`id: \"${id}\"`));\n" +
  "  if (!row || !row.includes(\"coach: 1\") || !row.includes(`skill: ${level},`)) {\n" +
  "    throw new Error(`site/bot.js coach ${id} must set Stockfish skill: ${level}`);\n" +
  "  }\n" +
  "}\n",
  "build guards");

const expected = {
  "site/script.js": "86c76dd1660cbf09c82bee8e40c22091cd5822e3b7880d3905869d216a6f950b",
  "site/bot.js": "abcb96bd1b70ec4d7eee7ae605dc51425279d165fbc0d2dc6bc22cf1580f5b16",
  "README.md": "8b250efed402561f101eda43af8c9ba7e01f28939b243801cbcf19a2465738c3",
  "scripts/build.mjs": "a8a1609bb5958b904a3938bbb11e9a1c6753ebad8d8899fa7e405bd5db1c5ecf"
};
for (const [file, data] of [["site/script.js", script], ["site/bot.js", bot], ["README.md", readme], ["scripts/build.mjs", build]]) {
  const got = sha256(Buffer.from(data));
  if (got !== expected[file]) throw new Error(`${file} did not match the tested coach update (${got})`);
  await write(file, data);
  console.log(`Updated ${file} (${got})`);
}
