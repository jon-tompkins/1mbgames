import { execSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const zip = `${root}submission.zip`;
if (existsSync(zip)) rmSync(zip);
execSync(`cd ${JSON.stringify(root + "dist")} && zip -X -r ${JSON.stringify(zip)} .`, { stdio: "inherit" });
const listing = execSync(`unzip -l ${JSON.stringify(zip)}`, { encoding: "utf8" });
console.log(listing);
let total = 0;
let count = 0;
const names = [];
for (const line of listing.split("\n")) {
  const m = line.match(/^\s*(\d+)\s+\d{2,4}-\d{2}-\d{2,4}\s+\d{2}:\d{2}\s+(.+)$/);
  if (!m) continue;
  if (m[2].endsWith("/")) continue;
  total += Number(m[1]);
  count++;
  names.push(m[2]);
}
console.log(`zip uncompressed payload: ${total} bytes across ${count} files`);
if (!names.includes("index.html")) {
  console.error("index.html is not at the zip root");
  process.exit(1);
}
if (names.some((n) => /(^|\/)(package\.json|vite\.config\.js)$/.test(n))) {
  console.error("build config leaked into the zip");
  process.exit(1);
}
if (total > 1048576) {
  console.error("zip payload over 1 MiB");
  process.exit(1);
}
