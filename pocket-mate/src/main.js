import "./style.css";
import { PUZZLES } from "./puzzles.js";
import {
  parseFen, toFen, clone, legalMoves, make, uciOf, uciToMove, sameMove,
  inCheck, isCheckmate, forcesMate, uniqueMateMove, punishment, scoreAll,
  kindOf, colorOf, sqToAlg,
} from "./chess.js";

const KEY = "pocket-mate-2";
const THEME = {
  m1: "Mate in 1", m2: "Mate in 2", m3: "Mate in 3", fork: "Fork", pin: "Pin", skewer: "Skewer",
  disc: "Discovery", remove: "Remove the guard", end: "Endgame", castle: "Castling", ep: "En passant",
  backrank: "Back rank", smother: "Smothered", decoy: "Decoy", deflect: "Deflection",
  promo: "Promotion", defend: "Defense", zwischen: "Zwischenzug",
};
const PACKS = [
  { id: "m1", name: "Mate in 1", mateIn: 1, blurb: "One clean blow." },
  { id: "m2", name: "Mate in 2", mateIn: 2, blurb: "Two moves. No exits." },
  { id: "m3", name: "Mate in 3", mateIn: 3, blurb: "Hold the line for three." },
  { id: "fork", name: "Forks", themes: ["fork", "ep", "zwischen"], blurb: "One piece, two problems." },
  { id: "pin", name: "Pins & ideas", themes: ["pin", "skewer", "disc", "remove", "deflect", "decoy"], blurb: "Lines, deflections, decoys." },
  { id: "pattern", name: "Patterns", themes: ["backrank", "smother", "promo", "defend", "castle"], blurb: "Back rank, smothered, promotion." },
  { id: "end", name: "Endgames", themes: ["end"], blurb: "Kings, rooks, and the last word." },
];
const BUDGET = {
  m1: 40000, m2: 75000, m3: 110000, fork: 55000, pin: 55000, skewer: 55000, disc: 60000,
  remove: 60000, end: 55000, castle: 50000, ep: 50000, backrank: 60000, smother: 70000,
  decoy: 80000, deflect: 80000, promo: 60000, defend: 50000, zwischen: 70000,
};
const PATHS = {
  1: `<circle cx="50" cy="22" r="12"/><path d="M36 38h28c2 10 8 22 8 34H28c0-12 6-24 8-34z"/><rect x="24" y="74" width="52" height="12" rx="5"/>`,
  2: `<path d="M14 80h58v-8H58c2-6 10-10 14-18 4-8 2-18-6-22 6-2 10-10 6-16-4-8-16-8-20-2l-6-8c-2-4-8-6-12-2-6 4-4 12 0 14-10 2-16 12-14 22 2 8 8 12 8 18v6H14z"/><circle class="eye" cx="58" cy="26" r="3.5"/>`,
  3: `<circle cx="50" cy="11" r="6"/><path fill-rule="evenodd" d="M50 18c-16 14-22 32-18 52h36c4-20-2-38-18-52zM46 40h8v18h-8z"/><rect x="26" y="74" width="48" height="12" rx="5"/>`,
  4: `<path d="M18 22h14v12h8V22h12v12h8V22h14v20c0 4-4 8-8 10v20H26V52c-4-2-8-6-8-10z"/><rect x="16" y="74" width="68" height="12" rx="5"/>`,
  5: `<circle cx="18" cy="28" r="9"/><circle cx="50" cy="12" r="9"/><circle cx="82" cy="28" r="9"/><path d="M16 34c10 8 18 16 20 40h28c2-24 10-32 20-40-8 12-22 14-34 14S24 46 16 34z"/><rect x="22" y="74" width="56" height="12" rx="5"/>`,
  6: `<path d="M42 2h16v12h12v14H58v8H42v-8H30V14h12z"/><path d="M28 40c4 2 8 14 10 34h24c2-20 6-32 10-34-4 10-14 12-22 12s-18-2-22-12z"/><rect x="22" y="74" width="56" height="12" rx="5"/>`,
};

const mem = {};
const app = document.querySelector("#app");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOVE_MS = reduce ? 16 : 210;
let audioCtx = null;
let profile = load();
const pieceEls = new Map();
const S = {
  screen: "home",
  mode: "rated",
  pack: null,
  puzzle: null,
  pos: null,
  ply: 0,
  mateLeft: 0,
  onLine: true,
  phase: "player",
  mistakes: 0,
  hints: 0,
  maxStars: 3,
  timed: false,
  t0: 0,
  budget: 35000,
  selected: null,
  legal: [],
  cursor: 0,
  keyCursor: false,
  last: null,
  manual: null,
  promo: null,
  status: "White to move",
  drag: null,
};

applyTheme(profile.settings.theme);
window.addEventListener("pointerdown", unlock, { passive: true });
window.addEventListener("keydown", onKey);
app.addEventListener("click", onClick);
app.addEventListener("pointerdown", onDown);
app.addEventListener("pointermove", onMove);
window.addEventListener("pointerup", onUp);
window.addEventListener("pointercancel", onUp);

function load() {
  const base = {
    rating: 800, games: 0, streak: 0, bestStreak: 0, dailyStreak: 0, lastDaily: "",
    solved: {}, recent: [], history: [], rushBest: 0,
    settings: { sound: true, coords: true, orient: "auto", theme: "library" },
  };
  try {
    const raw = storeGet(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    p.settings = { ...base.settings, ...(p.settings || {}) };
    p.solved = p.solved || {};
    p.recent = p.recent || [];
    p.history = p.history || [];
    p.rushBest = p.rushBest || 0;
    return { ...base, ...p, settings: p.settings };
  } catch {
    return base;
  }
}
function save() {
  try { storeSet(KEY, JSON.stringify(profile)); } catch { /* memory already holds it */ }
}
function storeGet(k) {
  try { return localStorage.getItem(k); } catch { return mem[k] ?? null; }
}
function storeSet(k, v) {
  mem[k] = v;
  try { localStorage.setItem(k, v); } catch { /* private mode or opaque iframe */ }
}

function decode(row, id) {
  const [theme, rating, mateIn, fen, moves] = row;
  return { id, theme, rating, mateIn, fen, moves: moves.split(" ") };
}
function allPuzzles() {
  return PUZZLES.map(decode);
}
function packPuzzles(pack) {
  return allPuzzles()
    .filter((p) => (pack.mateIn ? p.mateIn === pack.mateIn : pack.themes.includes(p.theme)))
    .sort((a, b) => a.rating - b.rating || a.id - b.id);
}
function pickRated() {
  const recent = new Set(profile.recent.slice(-8));
  let pool = allPuzzles().filter((p) => !recent.has(p.id) && !profile.solved[p.id]);
  if (!pool.length) pool = allPuzzles().filter((p) => !recent.has(p.id));
  if (!pool.length) pool = allPuzzles();
  pool.sort((a, b) => Math.abs(a.rating - profile.rating) - Math.abs(b.rating - profile.rating) || a.id - b.id);
  return pool[profile.games % Math.min(6, pool.length)];
}
function todayKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function dailyPuzzle() {
  const key = todayKey();
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const list = allPuzzles();
  return list[Math.abs(h) % list.length];
}
function rankName(r) {
  if (r < 900) return "Novice";
  if (r < 1100) return "Club";
  if (r < 1300) return "Tactician";
  if (r < 1550) return "Sharp";
  if (r < 1800) return "Master";
  return "Pocket GM";
}

function render() {
  document.documentElement.dataset.theme = profile.settings.theme;
  app.dataset.screen = S.screen;
  app.dataset.phase = S.screen === "play" ? S.phase : "";
  if (S.screen === "home") {
    app.innerHTML = homeHTML();
    startTeaser();
  } else if (S.screen === "packs") app.innerHTML = packsHTML();
  else if (S.screen === "settings") app.innerHTML = settingsHTML();
  else if (S.screen === "stats") app.innerHTML = statsHTML();
  else buildPlay();
}

function homeHTML() {
  const daily = dailyPuzzle();
  const done = profile.lastDaily === todayKey();
  const streak = profile.streak ? `<p class="rankline">${profile.streak} solved clean in a row</p>` : "";
  return `<section class="home">
    <header class="top">
      <div class="brand">
        <div class="crest" aria-hidden="true">${svg(2, "pw")}</div>
        <div><h1>Pocket Mate</h1><p class="tag">Tactics for the space between stops.</p></div>
      </div>
      ${muteBtn()}
    </header>
    <div class="preview" aria-hidden="true"><div class="frame"><div class="board nocoord" id="teaser"></div></div></div>
    <button class="go" data-act="play">Play</button>
    <div class="row tiers">
      <button class="ghost" data-act="band" data-lo="0" data-hi="900">Warmup</button>
      <button class="ghost" data-act="band" data-lo="900" data-hi="1250">Club</button>
      <button class="ghost" data-act="band" data-lo="1250" data-hi="3000">Sharp</button>
    </div>
    <p class="rankline">${rankName(profile.rating)} · <b>${profile.rating}</b></p>
    <button class="daily" data-act="daily">
      <span><small>Today's puzzle</small><strong>${THEME[daily.theme]}</strong></span>
      <span class="flame">${done ? "Solved" : profile.dailyStreak ? `${profile.dailyStreak} day streak` : "Fresh"}</span>
    </button>
    <div class="row">
      <button class="ghost" data-act="rush">Rush</button>
      <button class="ghost" data-act="stats">Stats</button>
    </div>
    <div class="row">
      <button class="ghost" data-act="packs">Packs</button>
      <button class="ghost" data-act="settings">Settings</button>
    </div>
    ${streak}
  </section>`;
}
function packsHTML() {
  const cards = PACKS.map((pack) => {
    const list = packPuzzles(pack);
    const done = list.filter((p) => profile.solved[p.id]).length;
    const pct = list.length ? Math.round(done / list.length * 100) : 0;
    return `<button class="pack" data-act="pack" data-pack="${pack.id}">
      <b>${pack.name}</b><span>${pack.blurb}</span>
      <span>${done}/${list.length}</span>
      <div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    </button>`;
  }).join("");
  return `<section class="sub"><header class="top"><button class="ghost" data-act="home">Back</button>${muteBtn()}</header>
    <h1>Packs</h1><div class="scroll">${cards}</div></section>`;
}
function settingsHTML() {
  const s = profile.settings;
  const sw = ["library", "sea", "midnight"].map((id) =>
    `<button class="swatch ${id} ${s.theme === id ? "on" : ""}" data-act="theme" data-theme="${id}">${id === "library" ? "Library" : id === "sea" ? "Sea glass" : "Midnight"}</button>`).join("");
  const orient = s.orient === "auto" ? "Auto" : s.orient === "white" ? "White" : "Black";
  return `<section class="sub"><header class="top"><button class="ghost" data-act="home">Back</button>${muteBtn()}</header>
    <h1>Settings</h1>
    <div class="scroll">
      <button class="setting" data-act="sound">Sound <b>${s.sound ? "On" : "Off"}</b></button>
      <button class="setting" data-act="coords">Coordinates <b>${s.coords ? "On" : "Off"}</b></button>
      <button class="setting" data-act="orient">Board <b>${orient}</b></button>
      <div class="swatches">${sw}</div>
    </div>
  </section>`;
}

function buildPlay() {
  const p = S.puzzle;
  app.innerHTML = `<section class="play">
    <div class="board-wrap"><div class="frame"><div class="board ${profile.settings.coords ? "" : "nocoord"}" id="board"
      data-id="${p.id}" data-fen="" data-phase="player" data-ply="0" data-mistakes="0" data-hints="0" data-maxstars="3">
      <div class="squares"></div><div class="rays"></div><div class="pieces"></div>
      <div class="promo" id="promo" hidden></div>
    </div></div></div>
    <div class="panel">
      <header class="hud">
        <div class="hud-row">
          <button class="iconbtn" data-act="home" aria-label="Back">${icon("back")}</button>
          <div class="titles"><b id="ptitle"></b><span id="psub"></span></div>
          <div class="stars" id="stars" aria-label="Stars at stake"></div>
          ${muteBtn()}
        </div>
        <div class="timer" ${S.mode === "rush" ? "hidden" : ""} aria-hidden="true"><i id="timer"></i></div>
      </header>
      <p class="status" id="status" role="status"></p>
      <div class="actions" ${S.mode === "rush" ? "hidden" : ""}>
        <button class="wide" data-act="hint">Hint</button>
        <button class="ghost" data-act="retry">Retry</button>
        <button class="ghost" data-act="solve">Solution</button>
      </div>
      <div class="sheet" id="sheet" hidden></div>
    </div>
  </section>`;
  const host = document.querySelector(".squares");
  for (let i = 0; i < 64; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sq";
    b.innerHTML = `<i class="dot"></i>`;
    host.appendChild(b);
  }
  rebuildPieces();
  paintSquares();
  updateHud();
}

function updateHud() {
  if (S.screen !== "play") return;
  const p = S.puzzle;
  const title = document.getElementById("ptitle");
  if (!title) return;
  const side = S.pos.turn === 0 ? "White" : "Black";
  if (S.mode === "rush" && S.rush) {
    title.textContent = "Puzzle rush";
    document.getElementById("psub").textContent = `${S.rush.score} solved · ${3 - S.rush.strikes} lives`;
    document.getElementById("stars").innerHTML = `<b id="rushclock" class="rushclock">${clockText()}</b>`;
  } else {
    title.textContent = THEME[p.theme] || p.theme;
    document.getElementById("psub").textContent = S.phase === "done"
      ? `Rating ${profile.rating}`
      : `${side} to move · puzzle ${p.rating}`;
    document.getElementById("stars").innerHTML = [0, 1, 2].map((i) => star(i < S.maxStars)).join("");
  }
  const status = document.getElementById("status");
  if (status && S.phase !== "done") status.textContent = S.status;
  const board = document.getElementById("board");
  if (board) {
    board.dataset.fen = toFen(S.pos);
    board.dataset.phase = S.phase;
    board.dataset.ply = String(S.ply);
    board.dataset.mistakes = String(S.mistakes);
    board.dataset.hints = String(S.hints);
    board.dataset.maxstars = String(S.maxStars);
    board.classList.toggle("nocoord", !profile.settings.coords);
  }
  app.dataset.phase = S.phase;
}

function paintSquares() {
  const buttons = document.querySelectorAll(".sq");
  const turn = S.pos.turn;
  const king = inCheck(S.pos) ? kingSquare(S.pos, turn) : -1;
  const rays = document.querySelector(".rays");
  if (rays) rays.innerHTML = "";
  const sel = S.selected != null ? S.pos.sq[S.selected] : 0;
  const slider = sel && (kindOf(sel) === 3 || kindOf(sel) === 4 || kindOf(sel) === 5);
  const quiet = new Map();
  buttons.forEach((btn, i) => {
    const col = i % 8;
    const row = (i / 8) | 0;
    const sq = sqFromCR(col, row);
    btn.dataset.sq = String(sq);
    const dark = ((sq & 7) + (sq >> 3)) % 2 === 0;
    btn.className = "sq" + (dark ? " dark" : "");
    if (S.last && (sq === S.last.f || sq === S.last.t)) btn.classList.add("moved");
    if (S.selected === sq) btn.classList.add("sel");
    if (S.hintFrom === sq) btn.classList.add("hf");
    if (S.hintTo === sq) btn.classList.add("ht");
    if (sq === king) btn.classList.add("check");
    if (S.keyCursor && sq === S.cursor) btn.classList.add("cursor");
    const hit = S.legal.find((m) => m.t === sq);
    if (hit && slider && !S.pos.sq[sq]) {
      const df = Math.sign((sq & 7) - (S.selected & 7));
      const dr = Math.sign((sq >> 3) - (S.selected >> 3));
      const key = df + ":" + dr;
      const prev = quiet.get(key);
      if (!prev || distSq(S.selected, sq) > distSq(S.selected, prev)) quiet.set(key, sq);
    } else if (hit) btn.classList.add("legal", S.pos.sq[sq] ? "cap" : "x");
    btn.setAttribute("aria-label", label(sq));
    btn.tabIndex = sq === S.cursor ? 0 : -1;
    btn.querySelectorAll(".coord").forEach((n) => n.remove());
    const name = sqToAlg(sq);
    if (row === 7) {
      const file = document.createElement("i");
      file.className = "coord file";
      file.textContent = name[0];
      btn.appendChild(file);
    }
    if (col === 0) {
      const rank = document.createElement("i");
      rank.className = "coord rank";
      rank.textContent = name[1];
      btn.appendChild(rank);
    }
  });
  if (rays && S.selected != null) {
    for (const to of quiet.values()) drawRay(rays, S.selected, to);
  }
}
function distSq(a, b) {
  return Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
}
function drawRay(host, from, to) {
  const a = xy(from);
  const b = xy(to);
  const x1 = (a.x + 0.5) * 12.5;
  const y1 = (a.y + 0.5) * 12.5;
  const x2 = (b.x + 0.5) * 12.5;
  const y2 = (b.y + 0.5) * 12.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const el = document.createElement("i");
  el.className = "ray";
  el.style.left = `${x1 + Math.cos(ang) * 5}%`;
  el.style.top = `${y1 + Math.sin(ang) * 5}%`;
  el.style.width = `${Math.max(0, len - 6)}%`;
  el.style.transform = `rotate(${ang * 180 / Math.PI}deg)`;
  host.appendChild(el);
}

function rebuildPieces() {
  const layer = document.querySelector(".pieces");
  if (!layer) return;
  layer.innerHTML = "";
  pieceEls.clear();
  for (let sq = 0; sq < 64; sq++) {
    const p = S.pos.sq[sq];
    if (!p) continue;
    spawn(sq, p, layer);
  }
}
function spawn(sq, piece, layer = document.querySelector(".pieces")) {
  const el = document.createElement("div");
  el.className = "pc " + (piece <= 6 ? "pw" : "pb");
  el.innerHTML = svg(kindOf(piece));
  place(el, sq);
  layer.appendChild(el);
  pieceEls.set(sq, el);
  return el;
}
function place(el, sq) {
  const { x, y } = xy(sq);
  el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
}
function orient() {
  if (S.manual) return S.manual;
  const o = profile.settings.orient;
  if (o === "white") return "w";
  if (o === "black") return "b";
  return S.puzzle && S.puzzle.fen.split(" ")[1] === "b" ? "b" : "w";
}
function xy(sq) {
  const f = sq & 7;
  const r = sq >> 3;
  return orient() === "w" ? { x: f, y: 7 - r } : { x: 7 - f, y: r };
}
function sqFromCR(col, row) {
  return orient() === "w" ? (7 - row) * 8 + col : row * 8 + (7 - col);
}
function sqFromPoint(e) {
  const board = document.getElementById("board");
  if (!board) return -1;
  const r = board.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  if (x < 0 || y < 0 || x >= r.width || y >= r.height) return -1;
  const col = Math.min(7, Math.floor(x / r.width * 8));
  const row = Math.min(7, Math.floor(y / r.height * 8));
  return sqFromCR(col, row);
}

function startPuzzle(puzzle, mode, pack) {
  S.screen = "play";
  S.mode = mode;
  S.pack = pack || null;
  S.puzzle = puzzle;
  S.pos = parseFen(puzzle.fen);
  S.ply = 0;
  S.mateLeft = puzzle.mateIn || 0;
  S.onLine = true;
  S.phase = "player";
  S.mistakes = 0;
  S.hints = 0;
  S.maxStars = 3;
  S.timed = false;
  S.t0 = performance.now();
  S.budget = BUDGET[puzzle.theme] || 50000;
  S.selected = null;
  S.legal = [];
  S.cursor = kingSquare(S.pos, S.pos.turn);
  S.keyCursor = false;
  S.last = null;
  S.manual = null;
  S.hintFrom = null;
  S.hintTo = null;
  S.promo = null;
  S.status = `${S.pos.turn === 0 ? "White" : "Black"} to move`;
  render();
}

function select(sq) {
  if (S.phase !== "player") return;
  const p = S.pos.sq[sq];
  if (S.selected != null) {
    const mv = S.legal.find((m) => m.t === sq && !m.p);
    const promos = S.legal.filter((m) => m.t === sq && m.p);
    if (mv) return tryMove(mv);
    if (promos.length) return openPromo(sq, promos);
  }
  if (p && colorOf(p) === S.pos.turn) {
    S.selected = sq;
    S.legal = legalMoves(S.pos).filter((m) => m.f === sq && (m.p === 0 || m.p === 5));
    S.status = "Dots mark the legal squares.";
  } else {
    S.selected = null;
    S.legal = [];
  }
  paintSquares();
  updateHud();
}

function tryMove(move) {
  if (S.phase !== "player") return;
  const legal = legalMoves(S.pos).find((m) => sameMove(m, move));
  if (!legal) {
    shake();
    audio.fail();
    return;
  }
  hidePromo();
  if (!isRight(legal)) {
    wrong(legal);
    return;
  }
  right(legal);
}

function isRight(move) {
  const u = uciOf(move);
  if (S.puzzle.mateIn) {
    const n = clone(S.pos);
    make(n, move);
    if (isCheckmate(n)) return true;
    if (S.mateLeft <= 1) return false;
    const replies = legalMoves(n);
    if (!replies.length) return false;
    return replies.every((r) => {
      const n2 = clone(n);
      make(n2, r);
      return forcesMate(n2, S.mateLeft - 1);
    });
  }
  if (u === S.puzzle.moves[S.ply]) return true;
  if (S.ply > 0) {
    const scored = scoreAll(clone(S.pos), 2);
    const mine = scored.scored.find((x) => sameMove(x.m, move));
    return !!(mine && mine.sc >= scored.bestSc - 1);
  }
  return false;
}

async function right(move) {
  S.phase = "anim";
  S.selected = null;
  S.legal = [];
  S.hintFrom = null;
  S.hintTo = null;
  if (S.puzzle.moves[S.ply] && uciOf(move) !== S.puzzle.moves[S.ply]) S.onLine = false;
  await playMove(move, true, true);
  S.ply++;
  if (S.puzzle.mateIn) S.mateLeft--;
  if (isCheckmate(S.pos) || S.ply >= S.puzzle.moves.length) return finish(true);
  const reply = pickReply();
  if (!reply) return finish(true);
  await wait(150);
  await playMove(reply, false);
  S.ply++;
  S.phase = "player";
  S.status = inCheck(S.pos) ? "Check. Your move." : "Your move.";
  paintSquares();
  updateHud();
}

function pickReply() {
  const ms = legalMoves(S.pos);
  if (!ms.length) return null;
  if (S.onLine && S.puzzle.moves[S.ply]) {
    const want = uciToMove(S.puzzle.moves[S.ply]);
    const hit = ms.find((m) => sameMove(m, want));
    if (hit) return hit;
  }
  S.onLine = false;
  return ms[0];
}

async function wrong(move) {
  if (S.mode === "rush") return rushMiss();
  S.phase = "threat";
  S.mistakes++;
  dropStar();
  audio.fail();
  const snap = clone(S.pos);
  const last = S.last;
  shake();
  await playMove(move, true);
  const threat = punishment(clone(S.pos));
  if (threat) {
    S.status = "They had an answer.";
    updateHud();
    await wait(320);
    await playMove(threat, false);
    await wait(680);
  } else {
    S.status = "Not that one.";
    updateHud();
    await wait(560);
  }
  S.pos = snap;
  S.last = last;
  S.selected = null;
  S.legal = [];
  rebuildPieces();
  paintSquares();
  S.phase = "player";
  S.status = `${S.pos.turn === 0 ? "White" : "Black"} to move`;
  updateHud();
}

async function playMove(move, mine, good) {
  const before = S.pos;
  const capSq = capturedSquare(before, move);
  const mover = pieceEls.get(move.f);
  if (capSq >= 0) {
    const cap = pieceEls.get(capSq);
    if (cap) {
      cap.classList.add("poof");
      pieceEls.delete(capSq);
      burst(move.t);
      setTimeout(() => cap.remove(), 260);
    }
  }
  if (kindOf(before.sq[move.f]) === 6 && Math.abs((move.t & 7) - (move.f & 7)) === 2) {
    const rf = move.t > move.f ? move.t + 1 : move.t - 2;
    const rt = move.t > move.f ? move.t - 1 : move.t + 1;
    const rook = pieceEls.get(rf);
    if (rook) {
      pieceEls.delete(rf);
      pieceEls.set(rt, rook);
      place(rook, rt);
    }
  }
  if (mover) {
    pieceEls.delete(move.f);
    pieceEls.set(move.t, mover);
    place(mover, move.t);
    if (move.p) {
      const side = before.sq[move.f] <= 6 ? "pw" : "pb";
      setTimeout(() => {
        mover.className = "pc " + side;
        mover.innerHTML = svg(move.p);
      }, MOVE_MS);
    }
  }
  const next = clone(before);
  make(next, move);
  S.pos = next;
  S.last = { f: move.f, t: move.t };
  paintSquares();
  if (good) audio.right();
  else if (capSq >= 0) audio.capture();
  else audio.move();
  if (inCheck(S.pos)) audio.check();
  if (mine) try { navigator.vibrate?.(12); } catch { /* unsupported */ }
  await wait(MOVE_MS + 30);
  if (!mover) rebuildPieces();
}

function capturedSquare(pos, move) {
  const p = pos.sq[move.f];
  if (p && kindOf(p) === 1 && move.t === pos.ep) return move.t + (colorOf(p) === 0 ? -8 : 8);
  return pos.sq[move.t] ? move.t : -1;
}

async function giveUp() {
  if (S.phase !== "player") return;
  S.phase = "anim";
  S.maxStars = 0;
  S.status = "Watch the finish.";
  updateHud();
  let guard = 0;
  while (guard++ < 8 && !isCheckmate(S.pos) && S.ply < S.puzzle.moves.length) {
    const m = nextIdea();
    if (!m) break;
    const legal = legalMoves(S.pos).find((x) => sameMove(x, m));
    if (!legal) break;
    await playMove(legal, true);
    S.ply++;
    if (S.puzzle.mateIn) S.mateLeft--;
    if (isCheckmate(S.pos) || S.ply >= S.puzzle.moves.length) break;
    const reply = pickReply();
    if (!reply) break;
    await wait(180);
    await playMove(reply, false);
    S.ply++;
  }
  finish(false);
}
function nextIdea() {
  if (S.puzzle.mateIn) {
    const uniq = uniqueMateMove(clone(S.pos), Math.max(1, S.mateLeft));
    if (uniq) return uniq;
    for (const m of legalMoves(S.pos)) {
      const n = clone(S.pos);
      make(n, m);
      if (isCheckmate(n)) return m;
    }
  }
  if (S.puzzle.moves[S.ply]) return uciToMove(S.puzzle.moves[S.ply]);
  return null;
}

function hint() {
  if (S.phase !== "player") return;
  const m = nextIdea();
  if (!m) return;
  S.hints++;
  dropStar();
  if (S.hintFrom == null) {
    S.hintFrom = m.f;
    S.selected = m.f;
    S.legal = legalMoves(S.pos).filter((x) => x.f === m.f && (x.p === 0 || x.p === 5));
    S.status = "This piece.";
  } else {
    S.hintTo = m.t;
    S.status = "To here.";
  }
  audio.hint();
  paintSquares();
  updateHud();
}
function dropStar() {
  if (S.maxStars > 1) S.maxStars--;
}

function recordHistory() {
  profile.history = profile.history || [];
  profile.history.push(profile.rating);
  if (profile.history.length > 48) profile.history.shift();
}
function finish(solved) {
  if (S.mode === "rush") {
    if (solved) rushPoint();
    return;
  }
  if (!S.timed && solved && performance.now() - S.t0 > S.budget) {
    S.timed = true;
    dropStar();
  }
  const stars = solved ? S.maxStars : 0;
  if (solved && stars >= 2) {
    profile.streak++;
    profile.bestStreak = Math.max(profile.bestStreak, profile.streak);
  } else profile.streak = 0;
  if (solved && S.mode === "daily" && profile.lastDaily !== todayKey()) {
    profile.dailyStreak = profile.lastDaily === todayKey(-1) ? profile.dailyStreak + 1 : 1;
    profile.lastDaily = todayKey();
  }
  const delta = rate(stars);
  if (solved) {
    const prev = profile.solved[S.puzzle.id];
    if (!prev || stars > prev.stars) profile.solved[S.puzzle.id] = { stars, ms: Math.round(performance.now() - S.t0) };
  }
  profile.recent.push(S.puzzle.id);
  profile.recent = profile.recent.slice(-12);
  profile.games++;
  recordHistory();
  save();
  S.phase = "done";
  if (solved && stars === 3) audio.success();
  else if (solved) audio.ok();
  else audio.fail();
  if (solved) celebrate();
  showSheet(solved, stars, delta);
  updateHud();
}
function rate(stars) {
  const score = stars >= 3 ? 1 : stars === 2 ? 0.65 : stars === 1 ? 0.35 : 0;
  const exp = 1 / (1 + 10 ** ((S.puzzle.rating - profile.rating) / 400));
  const k = profile.games < 15 ? 40 : 24;
  const next = Math.max(100, Math.min(2800, Math.round(profile.rating + k * (score - exp))));
  const delta = next - profile.rating;
  profile.rating = next;
  return delta;
}
function showSheet(solved, stars, delta) {
  const sheet = document.getElementById("sheet");
  if (!sheet) return;
  const line = solved
    ? (stars === 3 ? "Clean. That's the one." : stars === 2 ? "Got there." : "Messy, but it's mate enough.")
    : "Filed for next time.";
  const sign = delta > 0 ? `+${delta}` : `${delta}`;
  sheet.hidden = false;
  sheet.dataset.result = solved ? "1" : "0";
  sheet.dataset.stars = String(stars);
  const streakLine = solved && profile.streak > 1 ? `<p class="streak-pop">${profile.streak} in a row</p>` : "";
  sheet.innerHTML = `<h2>${solved ? praise() : "Shown."}</h2>
    <div class="bigstars" aria-label="${stars} stars">${[0, 1, 2].map((i) => star(i < stars)).join("")}</div>
    <p>${line} <span class="delta ${delta >= 0 ? "up" : "down"}">${sign}</span> · ${profile.rating}</p>
    ${streakLine}
    <div class="row"><button class="ghost" data-act="retry">Retry</button>
    <button class="next wide" data-act="next">${S.mode === "daily" ? "Done" : "Next"}</button></div>`;
}
function praise() {
  const t = S.puzzle.theme;
  if (t === "m1" || t === "m2" || t === "end") return "Mate.";
  if (t === "fork") return "Forked.";
  if (t === "pin") return "Pinned.";
  if (t === "skewer") return "Right through.";
  if (t === "disc") return "Surprise.";
  return "Guard down.";
}

function openPromo(sq, moves) {
  S.promo = { sq, moves };
  const box = document.getElementById("promo");
  const { x, y } = xy(sq);
  box.hidden = false;
  box.style.left = `calc(${x} * 12.5%)`;
  box.style.top = y < 4 ? `calc(${y + 1} * 12.5%)` : `calc(${y - 2} * 12.5%)`;
  const side = S.pos.turn === 0 ? "pw" : "pb";
  box.innerHTML = [5, 4, 3, 2].map((k) =>
    `<button data-act="promo" data-k="${k}" aria-label="Promote to ${" knight bishop rook queen".split(" ")[k] || "piece"}">${svg(k, side)}</button>`).join("");
}
function hidePromo() {
  S.promo = null;
  const box = document.getElementById("promo");
  if (box) box.hidden = true;
}

function onClick(e) {
  const t = e.target.closest("[data-act]");
  if (!t || S.drag) return;
  const act = t.dataset.act;
  if (act === "play") return startPuzzle(pickRated(), "rated");
  if (act === "rush") return startRush();
  if (act === "stats") { S.screen = "stats"; return render(); }
  if (act === "daily") return startPuzzle(dailyPuzzle(), "daily");
  if (act === "packs") { S.screen = "packs"; return render(); }
  if (act === "settings") { S.screen = "settings"; return render(); }
  if (act === "home") { S.screen = "home"; return render(); }
  if (act === "pack") {
    const pack = PACKS.find((p) => p.id === t.dataset.pack);
    const list = packPuzzles(pack);
    const next = list.find((p) => !profile.solved[p.id]) || list[0];
    return startPuzzle(next, "pack", pack);
  }
  if (act === "sound") { profile.settings.sound = !profile.settings.sound; save(); return render(); }
  if (act === "coords") { profile.settings.coords = !profile.settings.coords; save(); return render(); }
  if (act === "orient") {
    const order = ["auto", "white", "black"];
    profile.settings.orient = order[(order.indexOf(profile.settings.orient) + 1) % 3];
    save();
    return render();
  }
  if (act === "theme") {
    profile.settings.theme = t.dataset.theme;
    applyTheme(profile.settings.theme);
    save();
    return render();
  }
  if (act === "mute") {
    profile.settings.sound = !profile.settings.sound;
    save();
    document.querySelectorAll("[data-act=mute]").forEach((b) => b.setAttribute("aria-pressed", profile.settings.sound ? "false" : "true"));
    return;
  }
  if (act === "hint") return hint();
  if (act === "solve") return giveUp();
  if (act === "retry") {
    if (!S.puzzle || S.phase === "anim" || S.phase === "threat") return;
    return startPuzzle(S.puzzle, S.mode, S.pack);
  }
  if (act === "band") {
    const lo = Number(t.dataset.lo);
    const hi = Number(t.dataset.hi);
    const pool = allPuzzles().filter((p) => p.rating >= lo && p.rating < hi);
    const open = pool.filter((p) => !profile.solved[p.id]);
    const list = (open.length ? open : pool).sort((a, b) => a.rating - b.rating || a.id - b.id);
    if (!list.length) return;
    return startPuzzle(list[profile.games % list.length], "rated");
  }
  if (act === "flip") {
    S.manual = orient() === "w" ? "b" : "w";
    paintSquares();
    rebuildPieces();
    return;
  }
  if (act === "promo") {
    const k = Number(t.dataset.k);
    const mv = S.promo.moves.find((m) => m.p === k) || { ...S.promo.moves[0], p: k };
    hidePromo();
    return tryMove(mv);
  }
  if (act === "next") return nextPuzzle();
}

function nextPuzzle() {
  if (S.mode === "daily") { S.screen = "home"; return render(); }
  if (S.mode === "pack" && S.pack) {
    const list = packPuzzles(S.pack);
    const idx = list.findIndex((p) => p.id === S.puzzle.id);
    const later = list.slice(idx + 1).find((p) => !profile.solved[p.id]);
    const any = list.find((p) => !profile.solved[p.id] && p.id !== S.puzzle.id);
    return startPuzzle(later || any || list[(idx + 1) % list.length], "pack", S.pack);
  }
  startPuzzle(pickRated(), "rated");
}

function onDown(e) {
  if (S.screen !== "play" || S.phase !== "player") return;
  if (e.target.closest("[data-act]")) return;
  const sq = sqFromPoint(e);
  if (sq < 0) return;
  const piece = S.pos.sq[sq];
  if (piece && colorOf(piece) === S.pos.turn) {
    const board = document.getElementById("board");
    try { board.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
    S.drag = {
      id: e.pointerId, sq, el: pieceEls.get(sq), x: e.clientX, y: e.clientY, moved: false, board,
    };
    if (S.drag.el) S.drag.el.classList.add("drag");
    S.selected = sq;
    S.legal = legalMoves(S.pos).filter((m) => m.f === sq && (m.p === 0 || m.p === 5));
    paintSquares();
  } else if (S.selected != null) {
    select(sq);
  }
}
function onMove(e) {
  if (!S.drag || e.pointerId !== S.drag.id || !S.drag.el) return;
  const dx = e.clientX - S.drag.x;
  const dy = e.clientY - S.drag.y;
  if (Math.hypot(dx, dy) > 6) S.drag.moved = true;
  if (!S.drag.moved) return;
  const board = document.getElementById("board").getBoundingClientRect();
  const size = board.width / 8;
  const { x, y } = xy(S.drag.sq);
  const px = x * size + (e.clientX - S.drag.x);
  const py = y * size + (e.clientY - S.drag.y);
  S.drag.el.style.transform = `translate(${px}px, ${py}px)`;
}
function onUp(e) {
  if (!S.drag || e.pointerId !== S.drag.id) return;
  const drag = S.drag;
  S.drag = null;
  try { if (drag.board?.hasPointerCapture?.(e.pointerId)) drag.board.releasePointerCapture(e.pointerId); } catch { /* already released */ }
  if (drag.el) drag.el.classList.remove("drag");
  const sq = sqFromPoint(e);
  if (!drag.moved) {
    if (drag.el) place(drag.el, drag.sq);
    return;
  }
  if (sq < 0 || sq === drag.sq) {
    if (drag.el) place(drag.el, drag.sq);
    return;
  }
  const promos = S.legal.filter((m) => m.t === sq && m.p);
  const plain = S.legal.find((m) => m.t === sq && !m.p);
  if (plain) tryMove(plain);
  else if (promos.length) {
    if (drag.el) place(drag.el, drag.sq);
    openPromo(sq, legalMoves(S.pos).filter((m) => m.f === drag.sq && m.t === sq));
  } else {
    if (drag.el) place(drag.el, drag.sq);
    shake();
  }
}

function onKey(e) {
  unlock();
  if (S.screen !== "play" || S.phase === "done") {
    if (e.key === "m" || e.key === "M") profile.settings.sound = !profile.settings.sound, save();
    return;
  }
  const k = e.key;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter"].includes(k)) e.preventDefault();
  if (k === "h" || k === "H") return hint();
  if (k === "r" || k === "R") {
    if (S.puzzle && S.phase === "player") startPuzzle(S.puzzle, S.mode, S.pack);
    return;
  }
  if ((k === "f" || k === "F") && S.phase === "player") {
    S.manual = orient() === "w" ? "b" : "w";
    rebuildPieces();
    paintSquares();
    return;
  }
  if (k === "m" || k === "M") {
    profile.settings.sound = !profile.settings.sound;
    save();
    return;
  }
  if (k === "Escape") {
    S.selected = null;
    S.legal = [];
    hidePromo();
    paintSquares();
    return;
  }
  if (!S.keyCursor) S.keyCursor = true;
  const { x, y } = xy(S.cursor);
  let nx = x;
  let ny = y;
  if (k === "ArrowLeft") nx--;
  else if (k === "ArrowRight") nx++;
  else if (k === "ArrowUp") ny--;
  else if (k === "ArrowDown") ny++;
  else if (k === "Enter" || k === " ") {
    select(S.cursor);
    return;
  } else return;
  nx = Math.max(0, Math.min(7, nx));
  ny = Math.max(0, Math.min(7, ny));
  S.cursor = sqFromCR(nx, ny);
  paintSquares();
}

function clockText() {
  if (!S.rush) return "3:00";
  const left = Math.max(0, S.rush.ends - performance.now());
  const s = Math.ceil(left / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function startRush() {
  S.mode = "rush";
  S.rush = { ends: performance.now() + 180000, strikes: 0, score: 0, seen: [] };
  nextRush();
}
function nextRush() {
  if (!S.rush || performance.now() >= S.rush.ends) return endRush();
  const target = Math.min(2000, profile.rating - 150 + S.rush.score * 35);
  const pool = allPuzzles().filter((p) => !S.rush.seen.includes(p.id));
  const list = (pool.length ? pool : allPuzzles()).slice().sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
  const puzzle = list[0];
  S.rush.seen.push(puzzle.id);
  startPuzzle(puzzle, "rush");
}
async function rushPoint() {
  S.rush.score++;
  profile.rating = Math.min(2800, profile.rating + 5 + Math.min(10, S.rush.score));
  profile.rushBest = Math.max(profile.rushBest || 0, S.rush.score);
  recordHistory();
  save();
  audio.success();
  S.phase = "anim";
  S.status = `Solved · ${S.rush.score}`;
  updateHud();
  await wait(320);
  if (S.mode === "rush") nextRush();
}
async function rushMiss() {
  S.rush.strikes++;
  audio.fail();
  shake();
  S.phase = "anim";
  const idea = nextIdea();
  if (idea) {
    S.hintFrom = idea.f;
    S.hintTo = idea.t;
    paintSquares();
  }
  S.status = S.rush.strikes >= 3 ? "Third strike." : `Strike ${S.rush.strikes} of 3`;
  updateHud();
  await wait(700);
  if (S.rush.strikes >= 3 || performance.now() >= S.rush.ends) return endRush();
  nextRush();
}
function endRush() {
  if (!S.rush) { S.screen = "home"; return render(); }
  const score = S.rush.score;
  profile.rushBest = Math.max(profile.rushBest || 0, score);
  save();
  S.mode = "rated";
  S.rush = null;
  S.screen = "stats";
  render();
  const note = document.getElementById("rushnote");
  if (note) note.textContent = `Last rush: ${score}`;
}
function statsHTML() {
  const hist = profile.history && profile.history.length ? profile.history : [profile.rating];
  const min = Math.min(...hist);
  const max = Math.max(...hist);
  const pts = hist.map((r, i) => {
    const x = hist.length === 1 ? 140 : (i / (hist.length - 1)) * 280;
    const y = 78 - ((r - min) / (max - min || 1)) * 64;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const counts = {};
  for (const id of Object.keys(profile.solved)) {
    const theme = PUZZLES[id] && PUZZLES[id][0];
    if (!theme) continue;
    counts[theme] = (counts[theme] || 0) + 1;
  }
  const maxC = Math.max(1, ...Object.values(counts));
  const bars = Object.keys(counts).sort().map((theme) =>
    `<div class="barline"><span>${THEME[theme] || theme}</span><div class="bar"><i style="width:${Math.round(counts[theme] / maxC * 100)}%"></i></div><b>${counts[theme]}</b></div>`).join("")
    || `<p class="tag">Solve a puzzle and the bars show up.</p>`;
  return `<section class="sub"><header class="top"><button class="ghost" data-act="home">Back</button>${muteBtn()}</header>
    <h1>Stats</h1>
    <p class="rankline" id="rushnote">${rankName(profile.rating)} · <b>${profile.rating}</b> · best rush ${profile.rushBest || 0}</p>
    <svg class="graph" viewBox="0 0 280 88" aria-label="Rating graph"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="3"/></svg>
    <div class="scroll">${bars}</div>
  </section>`;
}
let teaserTimer = 0;
function startTeaser() {
  clearInterval(teaserTimer);
  const puzzle = allPuzzles().find((p) => p.mateIn === 2) || allPuzzles()[0];
  if (!puzzle) return;
  const frames = [];
  let pos = parseFen(puzzle.fen);
  frames.push(clone(pos));
  for (const u of puzzle.moves) {
    pos = clone(pos);
    make(pos, uciToMove(u));
    frames.push(clone(pos));
  }
  let i = 0;
  const draw = () => {
    const board = document.getElementById("teaser");
    if (!board) { clearInterval(teaserTimer); return; }
    board.innerHTML = miniFrom(frames[i % frames.length]);
    i++;
  };
  draw();
  teaserTimer = setInterval(draw, 850);
}
function miniFrom(pos) {
  let squares = "";
  let pieces = "";
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = (7 - row) * 8 + col;
      const p = pos.sq[sq];
      squares += `<i class="sq ${((sq & 7) + (sq >> 3)) % 2 === 0 ? "dark" : ""}"></i>`;
      if (p) {
        pieces += `<i class="pc ${p <= 6 ? "pw" : "pb"}" style="transform:translate(${col * 100}%,${row * 100}%)">${svg(kindOf(p))}</i>`;
      }
    }
  }
  return `<div class="squares">${squares}</div><div class="pieces">${pieces}</div>`;
}
function tick() {
  if (S.mode === "rush" && S.rush && S.screen === "play") {
    const clock = document.getElementById("rushclock");
    if (clock) clock.textContent = clockText();
    if (performance.now() >= S.rush.ends && S.phase !== "anim") endRush();
    return;
  }
  if (S.screen !== "play" || S.phase === "done" || S.timed) return;
  const bar = document.getElementById("timer");
  if (!bar) return;
  const left = Math.max(0, S.budget - (performance.now() - S.t0));
  bar.style.transform = `scaleX(${left / S.budget})`;
  if (left === 0) {
    S.timed = true;
    dropStar();
    S.status = "Time's up. A star slips.";
    updateHud();
  }
}

function celebrate() {
  const board = document.getElementById("board");
  if (!board) return;
  board.classList.add("solved");
  for (let i = 0; i < 10; i++) {
    const el = document.createElement("i");
    el.className = "confetti c" + (i % 3);
    el.style.left = `${8 + (i * 9) % 84}%`;
    el.style.animationDelay = `${i * 0.035}s`;
    board.appendChild(el);
  }
}
function shake() {
  const board = document.getElementById("board");
  if (!board) return;
  board.classList.remove("shake");
  void board.offsetWidth;
  board.classList.add("shake");
}
function burst(sq) {
  const layer = document.querySelector(".pieces");
  if (!layer) return;
  const el = document.createElement("i");
  el.className = "burst";
  const { x, y } = xy(sq);
  el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 420);
}
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
function kingSquare(pos, color) {
  const target = color === 0 ? 6 : 12;
  return pos.sq.indexOf(target);
}
function fenOf(pos) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.sq[r * 8 + f];
      if (!p) empty++;
      else {
        if (empty) { row += empty; empty = 0; }
        row += "PNBRQKpnbrqk"[p - 1];
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return rows.join("/") + (pos.turn ? " b" : " w");
}
function label(sq) {
  const p = S.pos.sq[sq];
  const name = sqToAlg(sq);
  if (!p) return name;
  const kind = "pawn knight bishop rook queen king".split(" ")[kindOf(p) - 1];
  return `${name}, ${p <= 6 ? "white" : "black"} ${kind}`;
}

function svg(kind, cls) {
  return `<svg class="${cls || ""}" viewBox="0 0 100 100" aria-hidden="true">${PATHS[kind]}</svg>`;
}
function star(on) {
  return `<svg class="${on ? "on" : "star off"}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6l2.7 5.6 6.2.9-4.5 4.3 1.1 6.1L12 16.8 6.5 19.5l1.1-6.1L3.1 9.1l6.2-.9z"/></svg>`;
}
function icon(name) {
  if (name === "back") return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15.5 4.5 8 12l7.5 7.5-1.4 1.4L5.2 12l8.9-8.9z"/></svg>`;
  return "";
}
function muteBtn() {
  const off = !profile.settings.sound;
  return `<button class="iconbtn" data-act="mute" aria-label="${off ? "Unmute" : "Mute"}" aria-pressed="${off ? "true" : "false"}">${off ? speaker(true) : speaker(false)}</button>`;
}
function speaker(muted) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>${muted ? `<path fill="currentColor" d="m16 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2"/>` : `<path fill="none" stroke="currentColor" stroke-width="2" d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7 7 0 0 1 0 11"/>`}</svg>`;
}
function miniBoard() {
  const map = { 0: 6, 7: 5, 62: 12, 53: 7, 54: 7, 55: 7, 4: 4 };
  let squares = "";
  let pieces = "";
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = (7 - row) * 8 + col;
      squares += `<i class="sq ${((sq & 7) + (sq >> 3)) % 2 === 0 ? "dark" : ""}"></i>`;
      if (map[sq]) {
        const el = svg(kindOf(map[sq]), map[sq] <= 6 ? "pw" : "pb");
        pieces += `<i class="pc ${map[sq] <= 6 ? "pw" : "pb"}" style="transform:translate(${col * 100}%,${row * 100}%)">${el}</i>`;
      }
    }
  }
  return `<div class="squares">${squares}</div><div class="pieces">${pieces}</div>`;
}

function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  const color = name === "sea" ? "#0e2f33" : name === "midnight" ? "#12141c" : "#241410";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = color;
}

function unlock() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  } catch { /* audio unavailable in this origin */ }
}
function tone(freq, dur, type, gain, slide) {
  if (!profile.settings.sound || !audioCtx) return;
  const t = audioCtx.currentTime;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(audioCtx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(dur, gain, freq) {
  if (!profile.settings.sound || !audioCtx) return;
  const n = Math.floor(audioCtx.sampleRate * dur);
  const buf = audioCtx.createBuffer(1, n, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = freq;
  const g = audioCtx.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(audioCtx.destination);
  src.start();
}
const audio = {
  move() { noise(0.05, 0.18, 420); tone(180, 0.07, "sine", 0.05); },
  capture() { noise(0.09, 0.28, 240); tone(110, 0.12, "triangle", 0.07, 70); },
  check() { tone(520, 0.08, "square", 0.04); setTimeout(() => tone(680, 0.1, "square", 0.04), 90); },
  hint() { tone(660, 0.07, "sine", 0.05); },
  ok() { tone(523, 0.1, "triangle", 0.06); setTimeout(() => tone(659, 0.14, "triangle", 0.06), 90); },
  success() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, "triangle", 0.06), i * 90));
  },
  fail() { tone(320, 0.12, "sawtooth", 0.03, 160); },
  right() { tone(698, 0.06, "sine", 0.045); setTimeout(() => tone(880, 0.08, "sine", 0.04), 55); },
};

setInterval(tick, 200);
render();
