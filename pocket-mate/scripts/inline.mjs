import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
let html = readFileSync(join(dist, "index.html"), "utf8");
const cssHref = html.match(/href="\.\/assets\/[^"]+\.css"/);
const jsSrc = html.match(/src="\.\/assets\/[^"]+\.js"/);
if (!cssHref || !jsSrc) {
  console.error("could not find built assets to inline");
  process.exit(1);
}
const cssPath = join(dist, cssHref[0].slice(6, -1));
const jsPath = join(dist, jsSrc[0].slice(5, -1));
const css = readFileSync(cssPath, "utf8").replace(/<\/style/gi, "<\\/style");
const js = readFileSync(jsPath, "utf8").replace(/<\/script/gi, "<\\/script");
html = html.replace(/<link rel="stylesheet"[^>]*>/, `<style>${css}</style>`);
html = html.replace(/<script type="module"[^>]*><\/script>/, `<script type="module">${js}</script>`);
writeFileSync(join(dist, "index.html"), html);
rmSync(join(dist, "assets"), { recursive: true, force: true });
const left = readdirSync(dist);
if (left.some((name) => name !== "index.html")) {
  console.error("unexpected dist files", left);
  process.exit(1);
}
console.log("inlined dist to a single index.html");
