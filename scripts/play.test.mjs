import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PUZZLES } from "../src/puzzles.js";
import { parseFen, legalMoves, uciOf } from "../src/chess.js";

const BASE = "http://127.0.0.1:8734/";
const shot = "screenshots";
mkdirSync(shot, { recursive: true });
mkdirSync("/opt/cursor/artifacts", { recursive: true });

const errors = [];
const requests = [];

function sqIndex(alg) {
  return (alg.charCodeAt(0) - 97) + (alg.charCodeAt(1) - 49) * 8;
}
function puzzleByFen(fen) {
  return PUZZLES.find((p) => p[3] === fen);
}

async function shotBoth(page, name) {
  await page.screenshot({ path: `${shot}/${name}.png` });
  await page.screenshot({ path: `/opt/cursor/artifacts/${name}.png` });
}

async function playMove(page, uci) {
  const from = sqIndex(uci.slice(0, 2));
  const to = sqIndex(uci.slice(2, 4));
  await page.locator(`#board [data-sq="${from}"]`).click();
  await page.locator(`#board [data-sq="${to}"]`).click();
}

async function boardFen(page) {
  return page.locator("#board").getAttribute("data-fen");
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
page.on("pageerror", (err) => errors.push(String(err)));
page.on("request", (req) => requests.push(req.url()));

await page.goto(BASE);
await page.getByRole("heading", { name: "Pocket Mate" }).waitFor();
await shotBoth(page, "title");

await page.getByRole("button", { name: "Packs" }).click();
await page.getByRole("button", { name: /Mate in 2/ }).click();
await page.locator("#board").waitFor();
const box = await page.locator("#board").boundingBox();
if (!box || box.width < 200) throw new Error(`board too small on desktop: ${JSON.stringify(box)}`);

let fen = await boardFen(page);
let row = puzzleByFen(fen);
if (!row || row[0] !== "m2") throw new Error(`expected mate in 2, got ${fen} ${row && row[0]}`);
const moves = row[4].split(" ");
await page.locator(`#board [data-sq="${sqIndex(moves[0].slice(0, 2))}"]`).click();
await shotBoth(page, "desktop");
await shotBoth(page, "mid-puzzle");
await page.locator(`#board [data-sq="${sqIndex(moves[0].slice(2, 4))}"]`).click();
await page.waitForFunction(() => document.querySelector("#board")?.dataset.ply === "2" && document.querySelector("#board")?.dataset.phase === "player");
const midFen = await boardFen(page);
if (midFen === fen) throw new Error("opponent reply did not change the position");
await playMove(page, moves[2]);
await page.locator("#sheet[data-result='1']").waitFor();
const stars = await page.locator("#sheet").getAttribute("data-stars");
if (stars !== "3") throw new Error(`expected 3 stars, got ${stars}`);
await page.waitForTimeout(450);
await shotBoth(page, "solved");
await shotBoth(page, "success");

await page.getByRole("button", { name: "Next", exact: true }).click();
await page.waitForFunction((prev) => document.querySelector("#board")?.dataset.fen !== prev, midFen);
fen = await boardFen(page);
row = puzzleByFen(fen);
if (!row) throw new Error(`unknown puzzle ${fen}`);
const good = row[4].split(" ")[0];
const pos = parseFen(fen);
const wrong = legalMoves(pos).map(uciOf).find((u) => u !== good && u.length === 4);
if (!wrong) throw new Error("no wrong move available");
await playMove(page, wrong);
await page.waitForFunction(() => document.querySelector("#board")?.dataset.mistakes === "1" && document.querySelector("#board")?.dataset.phase === "player");
const restored = await boardFen(page);
if (restored !== fen) throw new Error(`wrong move was not rewound: ${restored} vs ${fen}`);
await playMove(page, good);
if (row[2] === 2) {
  await page.waitForFunction(() => document.querySelector("#board")?.dataset.phase === "player" && document.querySelector("#board")?.dataset.ply === "2");
  await playMove(page, row[4].split(" ")[2]);
} else if (row[4].split(" ").length === 3) {
  await page.waitForFunction(() => document.querySelector("#board")?.dataset.ply === "2" && document.querySelector("#board")?.dataset.phase === "player");
  await playMove(page, row[4].split(" ")[2]);
}
await page.locator("#sheet[data-result='1']").waitFor();

await page.getByRole("button", { name: "Next", exact: true }).click();
await page.locator("#board[data-phase='player']").waitFor();
await page.getByRole("button", { name: "Hint" }).click();
await page.locator("#board .sq.hf").waitFor();
await page.getByRole("button", { name: "Hint" }).click();
await page.locator("#board .sq.ht").waitFor();
const hints = await page.locator("#board").getAttribute("data-hints");
const maxStars = await page.locator("#board").getAttribute("data-maxstars");
if (hints !== "2" || maxStars !== "1") throw new Error(`hint state ${hints} stars ${maxStars}`);

const before = await page.evaluate(() => localStorage.getItem("pocket-mate-2"));
const saved = JSON.parse(before);
if (!saved || saved.rating === 800 && saved.games < 1) throw new Error(`rating did not persist in memory: ${before}`);
await page.reload();
await page.getByRole("heading", { name: "Pocket Mate" }).waitFor();
const after = JSON.parse(await page.evaluate(() => localStorage.getItem("pocket-mate-2")));
if (after.games < 2) throw new Error(`reload lost progress: ${JSON.stringify(after)}`);
if (!Object.keys(after.solved).length) throw new Error("no solved puzzles stored");

await page.setViewportSize({ width: 350, height: 480 });
await page.goto(BASE);
await page.getByRole("heading", { name: "Pocket Mate" }).waitFor();
const homeClip = await page.evaluate(() => {
  const bad = [];
  for (const n of document.querySelectorAll("button, h1")) {
    const r = n.getBoundingClientRect();
    if (r.width < 2) continue;
    if (r.top < -1 || r.left < -1 || r.bottom > 481 || r.right > 351) bad.push(n.textContent.trim().slice(0, 24));
  }
  return bad;
});
if (homeClip.length) throw new Error("home clips: " + homeClip.join(", "));
await page.getByRole("button", { name: "Packs" }).click();
await page.getByRole("button", { name: /Forks/ }).click();
await page.locator("#board").waitFor();
const mobile = await page.locator("#board").boundingBox();
if (!mobile || mobile.width < 280 || mobile.width > 350) throw new Error(`350 layout board ${JSON.stringify(mobile)}`);
const sq = mobile.width / 8;
if (sq < 34) throw new Error(`squares too small ${sq}`);
await shotBoth(page, "puzzle-350");
await shotBoth(page, "mobile-350x480");
const clipped = await page.evaluate(() => {
  const nodes = [...document.querySelectorAll("button, h1, #board, .status")];
  const bad = [];
  for (const n of nodes) {
    if (n.hidden || n.closest("[hidden]")) continue;
    const r = n.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.top < -1 || r.left < -1 || r.bottom > 481 || r.right > 351) {
      bad.push(`${n.id || n.className} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.right)},${Math.round(r.bottom)}`);
    }
  }
  return bad;
});
if (clipped.length) throw new Error("350 clipping:\n" + clipped.join("\n"));
const forkFen = await boardFen(page);
const fork = puzzleByFen(forkFen);
await playMove(page, fork[4].split(" ")[0]);
await page.waitForFunction(() => {
  const b = document.querySelector("#board");
  return b && (b.dataset.phase === "done" || b.dataset.ply === "2" || b.dataset.phase === "player" && b.dataset.ply !== "0");
});

await page.setViewportSize({ width: 852, height: 393 });
await page.getByRole("button", { name: "Back", exact: true }).click().catch(() => {});
await page.goto(BASE);
await page.getByRole("button", { name: "Play" }).click();
await page.locator("#board").waitFor();
const land = await page.locator("#board").boundingBox();
if (!land || land.height < 250) throw new Error(`landscape board ${JSON.stringify(land)}`);
await page.keyboard.press("f");
await page.keyboard.press("h");
await page.locator("#board .sq.hf").waitFor();
await shotBoth(page, "landscape-852x393");

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(BASE);
await page.getByRole("button", { name: "Packs" }).click();
await page.getByRole("button", { name: /Mate in 3/ }).click();
await page.locator("#board").waitFor();
const m3fen = await boardFen(page);
const m3 = puzzleByFen(m3fen);
if (!m3 || m3[2] !== 3) throw new Error(`expected mate in 3, got ${m3 && m3[0]} ${m3 && m3[2]}`);
const m3moves = m3[4].split(" ");
for (let i = 0; i < m3moves.length; i += 2) {
  await playMove(page, m3moves[i]);
  if (i + 2 < m3moves.length) {
    await page.waitForFunction((ply) => {
      const b = document.querySelector("#board");
      return b && b.dataset.phase === "player" && b.dataset.ply === String(ply);
    }, i + 2);
  }
}
await page.locator("#sheet[data-result='1']").waitFor();

await page.setViewportSize({ width: 390, height: 700 });
await page.goto(BASE);
await page.getByRole("button", { name: "Rush" }).click();
await page.locator("#rushclock").waitFor();
const rushActions = await page.locator(".actions").getAttribute("hidden");
if (rushActions === null) throw new Error("rush still shows hint and solution");
await shotBoth(page, "rush");
await page.getByRole("button", { name: "Back", exact: true }).click();
await page.getByRole("button", { name: "Stats" }).click();
await page.getByRole("heading", { name: "Stats" }).waitFor();
await page.setViewportSize({ width: 1280, height: 800 });
await shotBoth(page, "stats");

const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith("data:"));
if (external.length) throw new Error(`external requests: ${external.join("\n")}`);
if (errors.length) throw new Error(`console errors:\n${errors.join("\n")}`);

const sand = await browser.newPage({ viewport: { width: 400, height: 560 } });
const sandErrors = [];
sand.on("pageerror", (err) => sandErrors.push(String(err)));
sand.on("console", (msg) => { if (msg.type() === "error") sandErrors.push(msg.text()); });
await sand.setContent(`<iframe sandbox="allow-scripts allow-pointer-lock" src="${BASE}" style="width:350px;height:480px;border:0"></iframe>`);
const frame = sand.frameLocator("iframe");
await frame.getByRole("button", { name: "Play" }).waitFor();
await frame.getByRole("button", { name: "Play" }).click();
await frame.locator("#board").waitFor();
const sandFen = await frame.locator("#board").getAttribute("data-fen");
const sandPuzzle = puzzleByFen(sandFen);
await frame.locator(`#board [data-sq="${sqIndex(sandPuzzle[4].slice(0, 2))}"]`).click();
await frame.locator(`#board [data-sq="${sqIndex(sandPuzzle[4].slice(2, 4))}"]`).click();
await frame.locator("#board").waitFor({ state: "visible" });
await sand.waitForTimeout(400);
if (sandErrors.length) throw new Error(`sandbox errors:\n${sandErrors.join("\n")}`);

console.log("played mate-in-2, rejected a wrong move, hints, packs, persistence, 350x480, 852x393, sandbox");
console.log("requests", requests.length, "unique", [...new Set(requests)].join(" "));
await browser.close();
