import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = await readFile(path.join(root, "src/lobby-worker.src.js"), "utf8");
const banner = "/*! Chess Arena — Online 1v1 lobby Worker (built). Source: src/lobby-worker.src.js. */";
const out = [banner, app.trim(), ""].join("\n");
await mkdir(path.join(root, "worker"), { recursive: true });
const outFile = path.join(root, "worker/chess-arena-lobby.js");
await writeFile(outFile, out, "utf8");
const hash = createHash("sha256").update(out).digest("hex");
console.log(`Built worker/chess-arena-lobby.js (${Buffer.byteLength(out)} bytes, sha256 ${hash})`);
