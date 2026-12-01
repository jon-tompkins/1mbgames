import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist/", import.meta.url));
const LIMIT = 1048576;
const MAX_FILES = 64;
const allowed = new Set([".html", ".htm", ".js", ".mjs", ".css", ".svg", ".json", ".glsl", ".txt", ".png", ".webp", ".woff2"]);

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else files.push(p);
  }
}
walk(root);

let bytes = 0;
const bad = [];
for (const p of files) {
  const ext = extname(p).toLowerCase();
  const size = statSync(p).size;
  bytes += size;
  const shown = relative(root, p);
  console.log(`${String(size).padStart(8)}  ${shown}`);
  if (!allowed.has(ext)) bad.push(`${shown} (${ext || "no ext"})`);
  if (/\.(html|js|mjs|css|svg|json|txt)$/.test(ext)) {
    const text = readFileSync(p, "utf8");
    if (/https?:\/\//i.test(text)) bad.push(`${shown} contains an external URL`);
  }
}
console.log(`dist uncompressed: ${bytes} bytes across ${files.length} files (limit ${LIMIT})`);
if (!files.some((p) => p.endsWith("/index.html") || p.endsWith("\\index.html") || p.endsWith("index.html"))) {
  bad.push("missing root index.html");
}
if (bytes > LIMIT) bad.push(`over size by ${bytes - LIMIT}`);
if (files.length > MAX_FILES) bad.push(`too many files: ${files.length}`);
if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
console.log("size check ok");
