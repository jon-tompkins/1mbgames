import { writeFileSync } from "node:fs";
import { PUZZLES } from "../src/puzzles.js";
import {
  parseFen, toFen, legalMoves, make, unmake, inCheck, isCheckmate, forcedLine, uciOf, kindOf,
} from "../src/chess.js";
import { checkPuzzle, playable } from "./puzzle-rules.mjs";

const book = PUZZLES.map(([theme, rating, mateIn, fen, moves]) => ({
  theme, rating, mateIn, fen, moves: moves.split(" "), pattern: "kept", spice: 0,
}));
const seen = new Set(book.map((p) => p.fen));
const added = {};
const cap = {
  m1: 90, m2: 110, m3: 75, promo: 28, defend: 36, fork: 36, zwischen: 24,
  backrank: 40, smother: 36, decoy: 28, deflect: 28,
};

function bump(theme) { added[theme] = (added[theme] || 0) + 1; }
function full(theme) { return (added[theme] || 0) >= (cap[theme] || 40); }

function census(s) {
  let pieces = 0, pawns = 0;
  for (const p of s.sq) {
    if (!p) continue;
    pieces++;
    if (p === 1 || p === 7) pawns++;
  }
  return { pieces, pawns };
}
function campOk(s) {
  const k = s.turn === 0 ? s.sq.indexOf(12) : s.sq.indexOf(6);
  const rank = k >> 3;
  if (s.turn === 0 && rank <= 1) return false;
  if (s.turn === 1 && rank >= 6) return false;
  return true;
}
function hasCheck(s) {
  for (const m of legalMoves(s)) {
    const u = make(s, m);
    const yes = inCheck(s);
    unmake(s, m, u);
    if (yes) return true;
  }
  return false;
}
function place(tokens, extra = {}) {
  const s = { sq: Array(64).fill(0), turn: 0, castle: extra.castle || 0, ep: extra.ep ?? -1 };
  for (const token of tokens) {
    const file = token.charCodeAt(token.length - 2) - 97;
    const rank = token.charCodeAt(token.length - 1) - 49;
    const sq = rank * 8 + file;
    const i = "PNBRQK".indexOf(token[0].toUpperCase());
    s.sq[sq] = token[0] === token[0].toUpperCase() ? i + 1 : i + 7;
  }
  return s;
}
function sqName(i) {
  return String.fromCharCode(97 + (i & 7)) + String.fromCharCode(49 + (i >> 3));
}

function classify(s, line, mateIn, hint) {
  if (hint === "defend" || hint === "zwischen" || hint === "fork" || hint === "promo") return hint;
  const first = line[0];
  if (first === "e1g1" || first === "e1c1" || first === "e8g8" || first === "e8c8") return "castle";
  if (line.some((m) => m.length > 4)) return "promo";
  const end = line[line.length - 1];
  const mateTo = end.slice(2, 4);
  const mateSq = (mateTo.charCodeAt(1) - 49) * 8 + (mateTo.charCodeAt(0) - 97);
  const mover = end[0] + end[1];
  const fromSq = (mover.charCodeAt(1) - 49) * 8 + (mover.charCodeAt(0) - 97);
  // Walk to the final position only if we need geometry. Use the starting piece on from-square of the mating move after earlier moves is hard.
  // Smother: mating move is a knight jump into the corner king's face, tagged by hint from the shell.
  if (hint === "smother") return "smother";
  if (hint === "backrank") return "backrank";
  const m0 = line[0];
  const t0 = (m0.charCodeAt(3) - 49) * 8 + (m0.charCodeAt(2) - 97);
  if (line[1]) {
    const rFrom = (line[1].charCodeAt(1) - 49) * 8 + (line[1].charCodeAt(0) - 97);
    const rTo = (line[1].charCodeAt(3) - 49) * 8 + (line[1].charCodeAt(2) - 97);
    const victim = s.sq[rFrom];
    if (rTo === t0 && victim === (s.turn === 0 ? 12 : 6)) return "decoy";
    if (rTo === t0 && victim && kindOf(victim) !== 6) return "deflect";
  }
  const king = s.turn === 0 ? 12 : 6;
  const ksq = s.sq.indexOf(king);
  const krank = ksq >> 3;
  const ahead = s.turn === 0 ? krank - 1 : krank + 1;
  let shield = 0;
  for (let f = 0; f < 8; f++) {
    const p = s.sq[ahead * 8 + f];
    if (p === (s.turn === 0 ? 7 : 1)) shield++;
  }
  if (shield >= 2 && (krank === 7 || krank === 0)) return "backrank";
  if (mateIn === 1) return "m1";
  if (mateIn === 2) return "m2";
  return "m3";
}

function push(s, mateIn, line, hint) {
  const theme = classify(s, line, mateIn, hint);
  if (full(theme) && full(mateIn === 1 ? "m1" : mateIn === 2 ? "m2" : "m3")) return false;
  const fen = toFen(s);
  if (seen.has(fen)) return false;
  const puzzle = { theme, mateIn, fen, moves: line, pattern: hint, spice: line.length > 3 ? 1 : 0 };
  const err = checkPuzzle(puzzle);
  if (err) return false;
  seen.add(fen);
  book.push(puzzle);
  bump(theme);
  bump(mateIn === 1 ? "m1" : mateIn === 2 ? "m2" : "m3");
  return true;
}

function tryDepths(s, hint, stop) {
  if (stop()) return false;
  const c = census(s);
  if (!playable(s) || c.pawns < 4 || c.pieces < 12 || c.pieces > 22 || !campOk(s)) return false;
  if (legalMoves(s).length < 6) return false;
  const one = forcedLine(s, 1);
  if (one) return push(s, 1, one, hint);
  if (!hasCheck(s)) return false;
  const two = forcedLine(s, 2);
  if (two) return push(s, 2, two, hint);
  if ((added.m3 || 0) >= cap.m3) return false;
  const three = forcedLine(s, 3);
  if (three) return push(s, 3, three, hint);
  return false;
}

function occupy(base, extra) {
  const tokens = base.concat(extra);
  const names = tokens.map((t) => t.slice(-2));
  if (new Set(names).size !== names.length) return null;
  return place(tokens);
}

const SHELLS = [
  ["Kg1", "Rf1", "Ra1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "kg8", "rf8", "pa7", "pb7", "pc7", "pf7", "pg7", "ph7"],
  ["Kg1", "Re1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "kg8", "qd8", "ra8", "pa7", "pb7", "pf7", "pg7", "ph7"],
  ["Kg1", "Pa2", "Pb2", "Pc2", "Pd2", "Ph2", "kh8", "rf8", "pg7", "ph7", "pa7", "pb7", "pc7"],
  ["Kg1", "Qd1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "kc8", "rd8", "pa7", "pb7", "pc7", "pd7", "pf7", "pg7"],
  ["Kb1", "Rc1", "Pa2", "Pb2", "Pc2", "Pe2", "Pf2", "Pg2", "Ph2", "kb8", "rc8", "pa7", "pb7", "pc7", "pe7", "pf7", "pg7"],
];
const QUEENS = ["a4", "b3", "c2", "d1", "d3", "e2", "e4", "f3", "g4", "h4", "h5", "a5", "b5", "c4", "d4", "c5", "f4", "g5", "b4", "a3", "h3", "e5", "d5", "c3"];
const KNIGHTS = ["f3", "c3", "e5", "d5", "h6", "c6", "f6", "g5", "e4", "d4", "b5", "a6", "h4", "g4", "c5", "f5"];

function genMates(stop) {
  for (const base of SHELLS) {
    const hint = base.includes("kh8") || base.includes("rf8") && base.includes("pg7") && !base.includes("kg8") ? "smother" : "shell";
    for (const q of QUEENS) {
      if (stop()) return;
      for (const n of KNIGHTS) {
        if (stop()) return;
        if ((added.m3 || 0) >= cap.m3 && (added.m2 || 0) >= cap.m2 && (added.m1 || 0) >= cap.m1) return;
        const s = occupy(base, ["Q" + q, "N" + n]);
        if (!s) continue;
        tryDepths(s, hint, stop);
      }
    }
  }
}

function genPromo(stop) {
  for (let f = 0; f < 8; f++) {
    for (const kr of [6, 7]) {
      for (const kf of [0, 1, 2, 3, 4, 5, 6, 7]) {
        if (stop() || full("promo")) return;
        const s = { sq: Array(64).fill(0), turn: 0, castle: 0, ep: -1 };
        const pawn = 6 * 8 + f;
        const king = kr * 8 + kf;
        if (king === pawn) continue;
        s.sq[pawn] = 1;
        s.sq[king] = 12;
        s.sq[6] = 6;
        for (const p of [8, 9, 10, 48, 49, 50, 51, 53]) if (p !== king && p !== pawn) s.sq[p] = p >= 48 ? 7 : 1;
        if (!playable(s) || !campOk(s)) continue;
        const line = forcedLine(s, 1) || (!hasCheck(s) ? null : forcedLine(s, 2));
        if (line && line.some((m) => m.length > 4)) push(s, line.length === 1 ? 1 : 2, line, "promo");
      }
    }
  }
}

function genDefend(stop) {
  const checkers = ["e8", "a4", "h4", "b5", "d8", "a5", "h5", "c8"];
  const blockers = ["d2", "f2", "c2", "e2", "g2", "d1", "f1"];
  for (const ch of checkers) {
    for (const block of blockers) {
      if (stop() || full("defend")) return;
      const tokens = ["Ke1", "Rh1", "Pa2", "Pb2", "Ph2", "q" + ch, "pa7", "pb7", "pc7", "ph7", "kg8", "P" + block];
      const names = tokens.map((t) => t.slice(-2));
      if (new Set(names).size !== names.length) continue;
      const s = place(tokens);
      if (!playable(s) || !inCheck(s) || !campOk(s)) continue;
      const ms = legalMoves(s);
      if (ms.length < 2 || ms.length > 8) continue;
      let saver = null;
      let losers = 0;
      let ambiguous = false;
      for (const m of ms) {
        const u = make(s, m);
        const doomed = !isCheckmate(s) && loses(s);
        unmake(s, m, u);
        if (doomed) losers++;
        else if (saver) { ambiguous = true; break; }
        else saver = m;
      }
      if (ambiguous) continue;
      if (!saver || losers < 1) continue;
      const puzzle = { theme: "defend", mateIn: 0, fen: toFen(s), moves: [uciOf(saver)], pattern: "defend", spice: 0 };
      if (seen.has(puzzle.fen)) continue;
      const err = checkPuzzle(puzzle);
      if (err) continue;
      seen.add(puzzle.fen);
      book.push(puzzle);
      bump("defend");
    }
  }
}
function loses(s) {
  const ms = legalMoves(s);
  for (const m of ms) {
    const u = make(s, m);
    if (isCheckmate(s)) { unmake(s, m, u); return true; }
    unmake(s, m, u);
  }
  return false;
}

function genZwischen(stop) {
  // A knight check is the only way to win a queen; grabbing a loose pawn is worse.
  const forks = [
    ["Kg1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "Ne5", "kg8", "qd8", "pa7", "pb7", "pc7", "pf7", "pg7", "ph7", "pb6", "Pc3"],
    ["Kg1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "Nc3", "ke8", "qh4", "pa7", "pb7", "pd7", "pf7", "pg7", "ph7", "Pc4"],
  ];
  for (const tokens of forks) {
    if (stop() || full("zwischen")) return;
    const names = tokens.map((t) => t.slice(-2));
    if (new Set(names).size !== names.length) continue;
    const s = place(tokens);
    if (!playable(s) || !hasCheck(s)) continue;
    const line = forcedLine(s, 1);
    if (line) { push(s, 1, line, "zwischen"); continue; }
    // tactical: first checking knight move that the verifier accepts
    for (const m of legalMoves(s)) {
      if (kindOf(s.sq[m.f]) !== 2 || s.sq[m.t]) continue;
      const u = make(s, m);
      const chk = inCheck(s);
      unmake(s, m, u);
      if (!chk) continue;
      const puzzle = { theme: "zwischen", mateIn: 0, fen: toFen(s), moves: [uciOf(m)], pattern: "zwischen", spice: 1 };
      if (seen.has(puzzle.fen)) continue;
      const err = checkPuzzle({ ...puzzle, moves: puzzle.moves });
      if (err) continue;
      seen.add(puzzle.fen);
      book.push(puzzle);
      bump("zwischen");
      break;
    }
  }
}

function rateNew() {
  const ranges = {
    m1: [560, 1100], m2: [900, 1600], m3: [1250, 2000],
    backrank: [700, 1500], smother: [900, 1700], decoy: [1100, 1900], deflect: [1000, 1850],
    promo: [800, 1600], defend: [1000, 1900], zwischen: [1100, 1950],
    fork: [720, 1550], castle: [1000, 1600],
  };
  const fresh = book.filter((p) => p.pattern !== "kept");
  const groups = new Map();
  for (const p of fresh) {
    if (!groups.has(p.theme)) groups.set(p.theme, []);
    groups.get(p.theme).push(p);
  }
  for (const [theme, list] of groups) {
    list.sort((a, b) => a.fen.localeCompare(b.fen));
    const span = ranges[theme] || [800, 1700];
    list.forEach((p, i) => {
      const t = list.length === 1 ? 0.5 : i / (list.length - 1);
      let rating = Math.round(span[0] + (span[1] - span[0]) * t);
      if (p.mateIn === 3) rating = Math.max(rating, 1200);
      if (p.mateIn === 2) rating = Math.max(rating, 880);
      p.rating = Math.min(2000, rating);
    });
  }
  book.sort((a, b) => a.rating - b.rating || a.theme.localeCompare(b.theme) || a.fen.localeCompare(b.fen));
}

function emit() {
  rateNew();
  const lines = book.map((p) => `  ["${p.theme}",${p.rating},${p.mateIn},"${p.fen}","${p.moves.join(" ")}"],`);
  writeFileSync(new URL("../src/puzzles.js", import.meta.url), `// Generated. Every line is engine-verified.\nexport const PUZZLES = [\n${lines.join("\n")}\n];\n`);
  const counts = {};
  for (const p of book) counts[p.theme] = (counts[p.theme] || 0) + 1;
  const mates = { 1: 0, 2: 0, 3: 0 };
  for (const p of book) if (p.mateIn) mates[p.mateIn]++;
  console.log("total", book.length, "mates", mates);
  console.log("themes", counts);
  console.log("added", added);
}

function besidePawn(s, sq) {
  const f = sq & 7;
  const r = sq >> 3;
  if (f === 0 || f === 7) return true;
  for (const df of [-1, 0, 1]) {
    for (const dr of [-1, 0, 1]) {
      if (!df && !dr) continue;
      const nf = f + df;
      const nr = r + dr;
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      const p = s.sq[nr * 8 + nf];
      if (p === 1 || p === 7) return true;
    }
  }
  return false;
}
function neighbors(puzzle) {
  const s = parseFen(puzzle.fen);
  const out = [];
  for (let sq = 0; sq < 64; sq++) {
    if (s.sq[sq]) continue;
    const rank = sq >> 3;
    if (rank < 1 || rank > 6 || !besidePawn(s, sq)) continue;
    const n = { sq: s.sq.slice(), turn: s.turn, castle: s.castle, ep: s.ep };
    n.sq[sq] = rank >= 4 ? 7 : 1;
    out.push(n);
  }
  return out;
}
function grow(mateIn, capNew, stop) {
  const seeds = book.filter((p) => p.mateIn === mateIn);
  let n = 0;
  let guard = 0;
  for (const seed of seeds) {
    if (n >= capNew || stop()) break;
    for (const variant of neighbors(seed)) {
      if (n >= capNew || stop()) break;
      if (seen.has(toFen(variant))) continue;
      guard++;
      if (guard > capNew * 8) return n;
      const line = forcedLine(variant, mateIn);
      if (!line) continue;
      if (push(variant, mateIn, line, seed.pattern === "kept" ? "grown" : seed.pattern)) n++;
    }
  }
  return n;
}
function main() {
  const start = Date.now();
  const stop = () => Date.now() - start > 110000;
  console.log("existing", book.length);
  console.log("grow m3", grow(3, 80, stop), `${Date.now() - start}ms`);
  console.log("grow m3 pass2", grow(3, 40, stop), `${Date.now() - start}ms`);
  console.log("grow m2", grow(2, 140, stop), `${Date.now() - start}ms`);
  console.log("grow m1", grow(1, 80, stop), `${Date.now() - start}ms`);
  genPromo(stop);
  genDefend(stop);
  console.log("after side themes", book.length, `${Date.now() - start}ms`);
  emit();
  const m3 = book.filter((p) => p.mateIn === 3).length;
  const m2 = book.filter((p) => p.mateIn === 2).length;
  if (book.length < 600 || m3 < 60) {
    console.error(`short book ${book.length} m2 ${m2} m3 ${m3}`);
    process.exit(1);
  }
}

main();
