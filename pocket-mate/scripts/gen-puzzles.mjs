import { writeFileSync } from "node:fs";
import {
  algToSq, sqToAlg, toFen, parseFen, clone, legalMoves, make, unmake, uciOf, uciToMove,
  sameMove, inCheck, isCheckmate, forcedLine, isAttacked, kindOf, VAL,
  ascii, materialWhite,
} from "../src/chess.js";
import { checkPuzzle, playable } from "./puzzle-rules.mjs";

const OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const book = [];
const seen = new Set();
const patCount = new Map();

function blank(turn = 0) {
  return { sq: new Array(64).fill(0), turn, castle: 0, ep: -1 };
}
function pc(ch) {
  const i = "PNBRQK".indexOf(ch.toUpperCase());
  return ch === ch.toUpperCase() ? i + 1 : i + 7;
}
function place(turn, tokens, extra = {}) {
  const s = blank(turn);
  for (const token of tokens) {
    s.sq[algToSq(token.slice(1))] = pc(token[0]);
  }
  if (extra.castle) s.castle = extra.castle;
  if (extra.ep != null) s.ep = extra.ep;
  return s;
}

function on(f, r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }
function knightTo(sq) {
  const f = sq & 7, r = sq >> 3, out = [];
  for (const [df, dr] of OFF) {
    const nf = f + df, nr = r + dr;
    if (on(nf, nr)) out.push(nr * 8 + nf);
  }
  return out;
}
function rayStep(a, b) {
  const df = (b & 7) - (a & 7);
  const dr = (b >> 3) - (a >> 3);
  if (!df && !dr) return null;
  const sf = Math.sign(df), sr = Math.sign(dr);
  if (sf && sr && Math.abs(df) !== Math.abs(dr)) return null;
  if (!sf && sr) return [0, sr];
  if (sf && !sr) return [sf, 0];
  if (sf && sr) return [sf, sr];
  return null;
}
function clearRay(s, a, b) {
  const step = rayStep(a, b);
  if (!step) return false;
  let f = (a & 7) + step[0], r = (a >> 3) + step[1];
  const tf = b & 7, tr = b >> 3;
  while (f !== tf || r !== tr) {
    if (s.sq[r * 8 + f]) return false;
    f += step[0];
    r += step[1];
  }
  return true;
}
function dist(a, b) {
  return Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
}

function patternCap(pattern, cap) {
  return (patCount.get(pattern) || 0) >= cap;
}
function remember(pattern) {
  patCount.set(pattern, (patCount.get(pattern) || 0) + 1);
}

function census(s) {
  let pieces = 0, pawns = 0;
  for (const p of s.sq) {
    if (!p) continue;
    pieces++;
    if (p === 1 || p === 7) pawns++;
  }
  return { pieces, pawns };
}
function richEnough(s) {
  const { pieces, pawns } = census(s);
  return pieces >= 8 && pieces <= 24 && pawns >= 2;
}
function hasCheck(s) {
  const ms = legalMoves(s);
  for (const m of ms) {
    const u = make(s, m);
    const yes = inCheck(s);
    unmake(s, m, u);
    if (yes) return true;
  }
  return false;
}

function campOk(s, theme) {
  if (theme === "castle") return true;
  const them = s.turn ^ 1;
  const k = them === 0 ? s.sq.indexOf(6) : s.sq.indexOf(12);
  const rank = k >> 3;
  if (s.turn === 0 && rank <= 1) return false;
  if (s.turn === 1 && rank >= 6) return false;
  return true;
}

function consider(theme, pattern, s, moves, mateIn, cap) {
  if (patternCap(pattern, cap)) return false;
  if (!playable(s) || !richEnough(s) || !campOk(s, theme)) return false;
  const fen = toFen(s);
  if (seen.has(fen)) return false;
  const puzzle = { theme, mateIn, fen, moves };
  const err = checkPuzzle(puzzle);
  if (err) return false;
  seen.add(fen);
  remember(pattern);
  book.push({ ...puzzle, pattern, spice: sacrifice(s, moves) ? 1 : 0 });
  return true;
}

function sacrifice(s, moves) {
  if (moves.length < 2) return false;
  const m = uciToMove(moves[0]);
  const r = uciToMove(moves[1]);
  return r.t === m.t && VAL[s.sq[m.f]] >= 3;
}

function acceptMate(s, mateIn, theme, pattern, cap) {
  if (patternCap(pattern, cap)) return false;
  const pieces = playable(s);
  if (!pieces || pieces > 24) return false;
  if (legalMoves(s).length < 3) return false;
  const line = forcedLine(s, mateIn);
  if (!line) return false;
  let pos = s;
  let ln = line;
  if (!richEnough(s)) {
    let found = null;
    for (const d of dress(s, new Set())) {
      if (!richEnough(d)) continue;
      const dl = forcedLine(d, mateIn);
      if (dl && dl[0] === line[0]) { found = d; ln = dl; break; }
    }
    if (!found) return false;
    pos = found;
  }
  const mover = pos.sq[uciToMove(ln[0]).f];
  const castled = kindOf(mover) === 6 && Math.abs((uciToMove(ln[0]).t & 7) - (uciToMove(ln[0]).f & 7)) === 2;
  if (kindOf(mover) === 6 && theme !== "end" && theme !== "castle" && !castled) return false;
  if (theme === "castle" && !castled) return false;
  if (!campOk(pos, theme)) return false;
  const fen = toFen(pos);
  if (seen.has(fen)) return false;
  seen.add(fen);
  remember(pattern);
  book.push({ theme, mateIn, fen, moves: ln, pattern, spice: sacrifice(pos, ln) ? 1 : 0 });
  return true;
}

/** Move, then every reply still drops `victim` for a net of at least 3. */
function winningLine(s, move, victim) {
  if (!legalMoves(s).some((m) => sameMove(m, move))) return null;
  const start = materialWhite(s);
  const a = clone(s);
  make(a, move);
  if (isCheckmate(a)) return [uciOf(move)];
  const replies = legalMoves(a);
  if (!replies.length) return null;
  let worst = null;
  for (const r of replies) {
    const b = clone(a);
    make(b, r);
    if (inCheck(b) && legalMoves(b).length === 0) return null;
    const caps = legalMoves(b).filter((m) => m.t === victim || VAL[b.sq[m.t]] >= 5);
    if (!caps.length) return null;
    let bestSwing = -999;
    let bestCap = null;
    for (const c of caps) {
      const cpos = clone(b);
      make(cpos, c);
      let swing;
      if (isCheckmate(cpos)) swing = 40;
      else {
        const rec = legalMoves(cpos);
        if (!rec.length) swing = materialWhite(cpos) - start;
        else {
          swing = 999;
          for (const rr of rec) {
            const d = clone(cpos);
            make(d, rr);
            swing = Math.min(swing, materialWhite(d) - start);
          }
        }
      }
      if (swing > bestSwing) { bestSwing = swing; bestCap = c; }
    }
    if (bestSwing < 3 || !bestCap) return null;
    if (!worst || bestSwing < worst.swing) worst = { reply: r, follow: bestCap, swing: bestSwing };
  }
  if (!worst) return null;
  return [uciOf(move), uciOf(worst.reply), uciOf(worst.follow)];
}

function dress(s, protect) {
  const sets = [
    ["a2", "b2", "c2", "f2", "a7", "b7"],
    ["a2", "b2", "g2", "h2", "c7", "h7"],
    ["b2", "c2", "d2", "e2", "a7", "b6"],
    ["f2", "g2", "h2", "a3", "b7", "c7"],
  ];
  const out = [];
  for (const set of sets) {
    const n = clone(s);
    let ok = true;
    for (const alg of set) {
      const sq = algToSq(alg);
      if (n.sq[sq] || protect.has(sq)) { ok = false; break; }
      const rank = sq >> 3;
      n.sq[sq] = rank >= 4 ? 7 : 1;
    }
    if (ok) out.push(n);
  }
  return out;
}

function tryDressed(theme, pattern, s, moves, mateIn, cap, keys) {
  const protect = new Set(keys);
  for (const d of dress(s, protect)) {
    if (mateIn) {
      if (acceptMate(d, mateIn, theme, pattern, cap)) return true;
    } else if (consider(theme, pattern, d, moves, 0, cap)) return true;
  }
  if (mateIn) return acceptMate(s, mateIn, theme, pattern, cap);
  return consider(theme, pattern, s, moves, 0, cap);
}

function countBook(theme) {
  return book.filter((p) => p.theme === theme).length;
}

// ---------- mates in 1 ----------

function mateBackRank() {
  const shelters = [
    { k: "g8", p: ["f7", "g7", "h7"] },
    { k: "h8", p: ["g7", "h7"], b: ["g8"] },
    { k: "a8", p: ["a7", "b7", "c7"] },
    { k: "b8", p: ["a7", "b7", "c7"] },
    { k: "g8", p: ["f7", "g7", "h7", "h6"] },
    { k: "e8", p: ["d7", "e7", "f7"] },
  ];
  const kings = ["g1", "h1", "a1", "b1", "c1"];
  for (const sh of shelters) {
    for (const file of "abcdefgh") {
      for (const rank of ["1", "2"]) {
        for (const wk of kings) {
          for (const piece of ["R", "Q"]) {
            const rook = piece + file + rank;
            const tokens = ["K" + wk, piece === "R" ? rook : rook, "k" + sh.k, ...sh.p.map((x) => "p" + x)];
            if (sh.b) tokens.push("r" + sh.b[0]);
            if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
            const s = place(0, tokens);
            // queen needs a protector on the mating square or the search will reject non-mates
            acceptMate(s, 1, "m1", "backrank", 10);
            if (piece === "Q") {
              // support the queen with a rook on the same file, home rank
              const s2 = clone(s);
              const rf = file.charCodeAt(0) - 97;
              if (!s2.sq[rf] && wk !== sqToAlg(rf)) {
                s2.sq[rf] = 4;
                acceptMate(s2, 1, "m1", "backrank", 10);
              }
            }
          }
        }
      }
    }
  }
}

function mateSmother() {
  const setups = [
    { k: "h8", block: "g8", pawns: ["g7", "h7"], hole: "f7" },
    { k: "a8", block: "b8", pawns: ["a7", "b7"], hole: "c7" },
    { k: "h8", block: "g8", pawns: ["h7", "g6"], hole: "f7" },
    { k: "a8", block: "b8", pawns: ["a7", "b6"], hole: "c7" },
  ];
  for (const st of setups) {
    const hole = algToSq(st.hole);
    for (const from of knightTo(hole)) {
      for (const blocker of ["r", "b", "n"]) {
        for (const wk of ["g1", "a1", "b1", "h1", "g2"]) {
          const tokens = ["K" + wk, "N" + sqToAlg(from), "k" + st.k, blocker + st.block, ...st.pawns.map((p) => "p" + p)];
          if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
          acceptMate(place(0, tokens), 1, "m1", "smother", 8);
        }
      }
    }
  }
}

function mateArabian() {
  const kings = ["h8", "a8", "h7", "a7", "g8", "b8"];
  for (const ks of kings) {
    const k = algToSq(ks);
    const near = [];
    for (let i = 0; i < 64; i++) if (i !== k && dist(i, k) <= 2) near.push(i);
    const rims = [];
    for (let i = 0; i < 64; i++) if ((i & 7) === 0 || (i & 7) === 7 || (i >> 3) === 0 || (i >> 3) === 7) rims.push(i);
    for (const n of near) {
      for (const r of rims) {
        if (r === k || r === n) continue;
        for (const wk of [0, 7]) {
          if (wk === k || wk === n || wk === r) continue;
          if (patternCap("arabian", 6)) return;
          const s = blank();
          s.sq[k] = 12;
          s.sq[n] = 2;
          s.sq[r] = 4;
          s.sq[wk] = 6;
          acceptMate(s, 1, "m1", "arabian", 6);
        }
      }
    }
  }
}

function mateQueenShelter() {
  const shelters = [
    ["g8", ["f7", "g7", "h7"]],
    ["a8", ["a7", "b7"]],
    ["h8", ["g7", "h7"]],
    ["e8", ["d7", "e7", "f7"]],
    ["c8", ["a7", "b7", "c7"]],
  ];
  for (const [ks, pawns] of shelters) {
    for (let q = 0; q < 64; q++) {
      for (const wk of ["a1", "b1", "c1", "g1", "h1", "a2"]) {
        const tokens = ["K" + wk, "Q" + sqToAlg(q), "k" + ks, ...pawns.map((p) => "p" + p)];
        if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
        acceptMate(place(0, tokens), 1, "m1", "qmate", 8);
      }
    }
  }
}

function mateCorridor() {
  // Rook mate on the edge with the white king cutting the king off.
  for (let kf = 0; kf < 8; kf++) {
    for (const kr of [0, 7]) {
      const k = kr * 8 + kf;
      for (let rf = 0; rf < 8; rf++) {
        for (let rr = 0; rr < 8; rr++) {
          const r = rr * 8 + rf;
          if (r === k) continue;
          for (const wk of [0, 4, 7, 56, 60, 63]) {
            if (wk === k || wk === r) continue;
            const s = blank();
            s.sq[k] = 12;
            s.sq[r] = 4;
            s.sq[wk] = 6;
            acceptMate(s, 1, "end", "krk", 8);
          }
        }
      }
    }
  }
}

function mateQueenKing() {
  for (let kf = 0; kf < 8; kf++) {
    for (const kr of [0, 7]) {
      const k = kr * 8 + kf;
      for (let q = 0; q < 64; q++) {
        if (q === k) continue;
        for (let wk = 0; wk < 64; wk++) {
          if (wk === k || wk === q) continue;
          if (Math.abs((wk & 7) - kf) > 3 || Math.abs((wk >> 3) - kr) > 3) continue;
          const s = blank();
          s.sq[k] = 12;
          s.sq[q] = 5;
          s.sq[wk] = 6;
          acceptMate(s, 1, "end", "kqk", 8);
        }
      }
    }
  }
}

function matePromo() {
  for (let f = 0; f < 8; f++) {
    const pawn = 6 * 8 + f;
    for (let kf = 0; kf < 8; kf++) {
      for (const kr of [6, 7]) {
        const k = kr * 8 + kf;
        if (k === pawn) continue;
        for (const wk of [0, 1, 7, 8, 48, 56]) {
          if (wk === k || wk === pawn) continue;
          const s = blank();
          s.sq[pawn] = 1;
          s.sq[k] = 12;
          s.sq[wk] = 6;
          acceptMate(s, 1, "end", "promo", 5);
        }
      }
    }
  }
}

// ---------- mates in 2 ----------

function mateSmother2() {
  const wings = [
    { k: "h8", rook: "f8", pawns: ["g7", "h7"], qTargets: ["g8"] },
    { k: "a8", rook: "c8", pawns: ["a7", "b7"], qTargets: ["b8"] },
    { k: "h8", rook: "f8", pawns: ["g7", "h7", "f7"], qTargets: ["g8"] },
  ];
  for (const w of wings) {
    const qt = algToSq(w.qTargets[0]);
    for (let q = 0; q < 64; q++) {
      if (q === qt) continue;
      for (const ns of knightTo(algToSq(w.k === "h8" ? "f7" : "c7"))) {
        // knight should also eye the queen's landing so the sac is sound, but let the solver decide
        for (const wk of ["g1", "a1", "h1", "b1"]) {
          const tokens = ["K" + wk, "Q" + sqToAlg(q), "N" + sqToAlg(ns), "k" + w.k, "r" + w.rook, ...w.pawns.map((p) => "p" + p)];
          if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
          const s = place(0, tokens);
          if (!legalMoves(s).some((m) => m.f === q && m.t === qt)) continue;
          acceptMate(s, 2, "m2", "smother2", 6);
        }
      }
    }
  }
}

function mateShelter2(stop) {
  const shelters = [
    ["g8", ["f7", "g7", "h7"]],
    ["h8", ["f7", "g7", "h7"]],
    ["a8", ["a7", "b7", "c7"]],
    ["g8", ["g7", "h7"]],
  ];
  const queens = [];
  for (let r = 0; r < 6; r++) for (let f = 0; f < 8; f++) queens.push(r * 8 + f);
  const rooks = [];
  for (let f = 0; f < 8; f++) { rooks.push(f); rooks.push(8 + f); }
  const bq = ["d8", "c8", "b8", "a8", "e7", "d7", "c7", "a5", "a6", "b6"];
  for (const [ks, pawns] of shelters) {
    for (const qs of bq) {
      for (const rq of queens) {
        if (stop()) return;
        for (const rr of rooks) {
          if (stop() || patternCap("shelter2", 10)) return;
          for (const wk of ["g1", "h1"]) {
            const tokens = ["K" + wk, "Q" + sqToAlg(rq), "R" + sqToAlg(rr), "k" + ks, "q" + qs, ...pawns.map((p) => "p" + p)];
            if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
            acceptMate(place(0, tokens), 2, "m2", "shelter2", 10);
          }
        }
      }
    }
  }
}

function mateTwoRook(stop) {
  const kings = ["h8", "a8", "h7", "a7", "g8", "b8", "h6", "a6"];
  for (const ks of kings) {
    for (let r1 = 0; r1 < 64; r1 += 1) {
      if (stop()) return;
      for (let r2 = r1 + 1; r2 < 64; r2 += 2) {
        if (stop() || patternCap("ladder", 5)) return;
        for (const wk of [0, 7]) {
          const k = algToSq(ks);
          if (r1 === k || r2 === k || wk === k) continue;
          const s = blank();
          s.sq[k] = 12;
          s.sq[r1] = 4;
          s.sq[r2] = 4;
          s.sq[wk] = 6;
          acceptMate(s, 2, "end", "ladder", 5);
        }
      }
    }
  }
}

function mateQueenRookEdge(stop) {
  // Queen and rook versus a king stuck on the rim with one or two pawns.
  const kings = ["a4", "a5", "h4", "h5", "a6", "h6", "c8", "f8"];
  for (const ks of kings) {
    for (let q = 0; q < 64; q += 1) {
      if (stop()) return;
      for (let r = 0; r < 64; r += 3) {
        if (stop() || patternCap("qr2", 8)) return;
        const k = algToSq(ks);
        if (q === k || r === k || q === r || k === 0 || q === 0 || r === 0) continue;
        const s = blank();
        s.sq[k] = 12;
        s.sq[q] = 5;
        s.sq[r] = 4;
        s.sq[0] = 6;
        // a blocking pawn
        const pf = (k & 7) === 0 ? 1 : 6;
        const pr = (k >> 3);
        const pawn = pr * 8 + pf;
        if (!s.sq[pawn]) s.sq[pawn] = 7;
        acceptMate(s, 2, "m2", "qr2", 8);
      }
    }
  }
}

// ---------- tactics ----------

const KING_TRY = [0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 16, 23];

function addTactic(theme, pattern, s, move, victim, cap, keys) {
  if (patternCap(pattern, cap)) return false;
  if (!s.sq[move.f] || kindOf(s.sq[move.f]) === 6) return false;
  if (inCheck(s)) return false;
  if ((theme === "fork" || theme === "skewer" || theme === "disc") && isAttacked(s, move.t, 1)) return false;
  const line = winningLine(s, move, victim);
  if (!line || line.length !== 3) return false;
  const first = uciToMove(line[0]);
  if (first.t === victim && VAL[s.sq[victim]] >= 5 && theme !== "remove") return false;
  const protect = new Set(keys);
  for (const d of dress(s, protect)) {
    const dline = winningLine(d, move, victim);
    if (!dline || dline[0] !== line[0]) continue;
    if (consider(theme, pattern, d, dline, 0, cap)) return true;
  }
  return consider(theme, pattern, s, line, 0, cap);
}

function genForks(stop) {
  // Knight forks: landing attacks king and a heavy piece, from a knight move.
  for (let land = 0; land < 64; land++) {
    if (stop() || patternCap("nfork", 16)) break;
    const eyes = knightTo(land);
    for (const origin of eyes) {
      for (const k of eyes) {
        if (k === origin) continue;
        for (const v of eyes) {
          if (v === origin || v === k) continue;
          for (const vp of [11, 10]) {
            if (patternCap("nfork", 16)) return;
            for (const wk of KING_TRY) {
              if (wk === land || wk === origin || wk === k || wk === v) continue;
              const s = blank();
              s.sq[origin] = 2;
              s.sq[k] = 12;
              s.sq[v] = vp;
              s.sq[wk] = 6;
              if (!playable(s)) continue;
              const move = { f: origin, t: land, p: 0 };
              addTactic("fork", "nfork", s, move, v, 16, [origin, land, k, v, wk]);
            }
          }
        }
      }
    }
  }
  // Queen forks, not colinear.
  for (let land = 0; land < 64; land++) {
    if (stop() || patternCap("qfork", 8)) break;
    for (let origin = 0; origin < 64; origin += 2) {
      if (stop() || patternCap("qfork", 8)) return;
      if (!rayStep(origin, land)) continue;
      for (let k = 0; k < 64; k += 2) {
        if (!rayStep(land, k) || k === origin) continue;
        for (let v = 0; v < 64; v += 2) {
          if (patternCap("qfork", 8)) return;
          if (!rayStep(land, v) || v === k || v === origin || v === land) continue;
          if (rayStep(k, v) && rayStep(land, k) && sameDir(land, k, v)) continue;
          for (const vp of [10, 11]) {
            for (const wk of [0, 7, 8]) {
              if ([land, origin, k, v].includes(wk)) continue;
              const s = blank();
              s.sq[origin] = 5;
              s.sq[k] = 12;
              s.sq[v] = vp;
              s.sq[wk] = 6;
              if (!playable(s) || !clearRay(s, origin, land)) continue;
              addTactic("fork", "qfork", s, { f: origin, t: land, p: 0 }, v, 8, [origin, land, k, v, wk]);
            }
          }
        }
      }
    }
  }
}

function sameDir(from, a, b) {
  const d1 = rayStep(from, a);
  const d2 = rayStep(from, b);
  return d1 && d2 && d1[0] === d2[0] && d1[1] === d2[1];
}

function genSkewers(stop) {
  const sliders = [4, 5, 3];
  for (let land = 0; land < 64; land++) {
    if (stop() || patternCap("skewer", 12)) break;
    for (const piece of sliders) {
      for (let distK = 1; distK <= 4; distK++) {
        for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          if (stop()) return;
          if (piece === 4 && df && dr) continue;
          if (piece === 3 && !(df && dr)) continue;
          const kf = (land & 7) + df * distK;
          const kr = (land >> 3) + dr * distK;
          if (!on(kf, kr)) continue;
          const k = kr * 8 + kf;
          for (let distV = 1; distV <= 3; distV++) {
            const vf = kf + df * distV;
            const vr = kr + dr * distV;
            if (!on(vf, vr)) continue;
            const v = vr * 8 + vf;
            for (const origin of sliderOrigins(land, piece)) {
              if (patternCap("skewer", 12)) return;
              if (origin === k || origin === v || origin === land) continue;
              for (const vp of [11, 10]) {
                for (const wk of [0, 7]) {
                  if ([land, origin, k, v].includes(wk)) continue;
                  const s = blank();
                  s.sq[origin] = piece;
                  s.sq[k] = 12;
                  s.sq[v] = vp;
                  s.sq[wk] = 6;
                  if (!playable(s)) continue;
                  if (!clearRay(s, origin, land) || !clearRay(s, land, k) || !clearRay(s, k, v)) continue;
                  addTactic("skewer", "skewer", s, { f: origin, t: land, p: 0 }, v, 12, [origin, land, k, v, wk]);
                }
              }
            }
          }
        }
      }
    }
  }
}

function sliderOrigins(land, piece) {
  const dirs = piece === 3
    ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
    : piece === 4
      ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
      : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const out = [];
  const f0 = land & 7, r0 = land >> 3;
  for (const [df, dr] of dirs) {
    for (let d = 1; d <= 7; d++) {
      const f = f0 + df * d, r = r0 + dr * d;
      if (!on(f, r)) break;
      out.push(r * 8 + f);
    }
  }
  return out;
}

function guardLanding(s, land) {
  const f = land & 7, r = land >> 3;
  for (const df of [-1, 1]) {
    const pf = f + df, pr = r - 1;
    if (!on(pf, pr)) continue;
    const sq = pr * 8 + pf;
    if (!s.sq[sq]) { s.sq[sq] = 1; return true; }
  }
  return false;
}

function genPins(stop) {
  // Move a bishop or rook onto a ray that pins a queen/rook to its king, then take it.
  for (let k = 0; k < 64; k++) {
    if (stop() || patternCap("pin", 12)) break;
    for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const diag = df && dr;
      for (let gap = 1; gap <= 4; gap++) {
        const vf = (k & 7) + df * gap;
        const vr = (k >> 3) + dr * gap;
        if (!on(vf, vr)) break;
        const v = vr * 8 + vf;
        for (let beyond = 1; beyond <= 4; beyond++) {
          const lf = vf + df * beyond;
          const lr = vr + dr * beyond;
          if (!on(lf, lr)) break;
          const land = lr * 8 + lf;
          if (diag) continue;
          const piece = 4;
          for (const origin of sliderOrigins(land, piece)) {
            if (patternCap("pin", 12)) return;
            if ([k, v, land].includes(origin)) continue;
            for (const vp of [11, 10]) {
              for (const wk of [0, 7, 56]) {
                if ([k, v, land, origin].includes(wk)) continue;
                const s = blank();
                s.sq[k] = 12;
                s.sq[v] = vp;
                s.sq[origin] = piece === 3 && !diag ? 5 : piece;
                if (!diag && piece === 4) s.sq[origin] = 4;
                s.sq[wk] = 6;
                if (!guardLanding(s, land)) continue;
                if (!playable(s)) continue;
                if (!clearRay(s, origin, land) || !clearRay(s, land, v) || !clearRay(s, v, k)) continue;
                addTactic("pin", "pin", s, { f: origin, t: land, p: 0 }, v, 12, [k, v, land, origin, wk]);
              }
            }
          }
        }
      }
    }
  }
}

function genDiscSeeds(stop) {
  for (let file = 0; file < 8; file++) {
    if (stop() || patternCap("disc", 10)) break;
    for (let ks = 3; ks <= 7; ks++) {
      for (let ns = 1; ns < ks; ns++) {
        const king = ks * 8 + file;
        const knight = ns * 8 + file;
        const rook = file;
        const wk = file < 7 ? file + 1 : file - 1;
        for (const dest of knightTo(knight)) {
          if ((dest & 7) === file) continue;
          if (dest === king || dest === wk || dest === rook) continue;
          for (const q of knightTo(dest)) {
            if (patternCap("disc", 10)) return;
            if ([king, knight, rook, wk, dest].includes(q)) continue;
            if ((q >> 3) === 0 || (q & 7) === file) continue;
            const s = blank();
            s.sq[king] = 12;
            s.sq[q] = 11;
            s.sq[knight] = 2;
            s.sq[rook] = 4;
            s.sq[wk] = 6;
            if (inCheck(s)) continue;
            if (isAttacked(s, dest, 1)) continue;
            addTactic("disc", "disc", s, { f: knight, t: dest, p: 0 }, q, 10, [king, q, knight, rook, wk, dest]);
          }
        }
      }
    }
  }
}

function genDiscovered(stop) {
  // Slider, friendly blocker, enemy king on a line. Blocker steps off and attacks a heavy piece.
  for (let k = 48; k < 64; k += 1) {
    if (stop() || patternCap("disc", 10)) break;
    for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const diag = !!(df && dr);
      for (let bd = 1; bd <= 5; bd++) {
        const bf = (k & 7) + df * bd, br = (k >> 3) + dr * bd;
        if (!on(bf, br)) break;
        const blocker = br * 8 + bf;
        for (let sd = bd + 1; sd <= 7; sd++) {
          const sf = (k & 7) + df * sd, sr = (k >> 3) + dr * sd;
          if (!on(sf, sr)) break;
          const slider = sr * 8 + sf;
          for (const land of knightTo(blocker).concat(orthoStep(blocker))) {
            if (patternCap("disc", 10)) return;
            if (land === k || land === slider || land === blocker) continue;
            if (rayStep(land, slider) && sameDir(slider, blocker, land)) continue;
            for (let v = 0; v < 64; v += 2) {
              if ([k, blocker, slider, land].includes(v)) continue;
              // landed piece must attack v
              const attacks = knightTo(land).includes(v) || (rayStep(land, v) && clearBetweenEmpty(land, v));
              if (!attacks) continue;
              for (const vp of [11, 10]) {
                for (const wk of [0, 7]) {
                  if ([k, blocker, slider, land, v].includes(wk)) continue;
                  const s = blank();
                  s.sq[k] = 12;
                  s.sq[v] = vp;
                  s.sq[blocker] = 2;
                  s.sq[slider] = diag ? 3 : 4;
                  s.sq[wk] = 6;
                  if (!playable(s)) continue;
                  if (!clearRay(s, slider, k)) continue;
                  // blocker is on the ray; clearRay from slider to king is false if blocker sits there.
                  // Check squares strictly between slider and blocker, and between blocker and king, are empty.
                  if (!gapClear(s, slider, blocker) || !gapClear(s, blocker, k)) continue;
                  addTactic("disc", "disc", s, { f: blocker, t: land, p: 0 }, v, 10, [k, blocker, slider, land, v, wk]);
                }
              }
            }
          }
        }
      }
    }
  }
}

function orthoStep(sq) {
  const f = sq & 7, r = sq >> 3, out = [];
  for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (on(f + df, r + dr)) out.push((r + dr) * 8 + (f + df));
  }
  return out;
}
function clearBetweenEmpty(a, b) {
  const step = rayStep(a, b);
  if (!step) return false;
  let f = (a & 7) + step[0], r = (a >> 3) + step[1];
  while (f !== (b & 7) || r !== (b >> 3)) {
    f += step[0];
    r += step[1];
    if (!on(f, r)) return false;
  }
  return true;
}
function gapClear(s, a, b) {
  const step = rayStep(a, b);
  if (!step) return false;
  let f = (a & 7) + step[0], r = (a >> 3) + step[1];
  const tf = b & 7, tr = b >> 3;
  while (f !== tf || r !== tr) {
    if (s.sq[r * 8 + f]) return false;
    f += step[0];
    r += step[1];
  }
  return true;
}

function genRemove(stop) {
  // Capture a knight that solely defends a queen, with check, then take the queen.
  for (let q = 0; q < 64; q += 1) {
    if (stop() || patternCap("remove", 8)) break;
    for (const def of knightTo(q)) {
      for (const k of knightTo(def)) {
        if (k === q) continue;
        for (const origin of knightTo(def)) {
          if ([q, def, k].includes(origin)) continue;
          for (const wk of [0, 7, 56]) {
            if ([q, def, k, origin].includes(wk)) continue;
            const s = blank();
            s.sq[q] = 11;
            s.sq[def] = 8;
            s.sq[k] = 12;
            s.sq[origin] = 2;
            s.sq[wk] = 6;
            if (!playable(s)) continue;
            // Queen is the only other guard we care about: defender is the knight.
            // First move captures the knight and should check via the capture square.
            addTactic("remove", "remove", s, { f: origin, t: def, p: 0 }, q, 8, [q, def, k, origin, wk]);
          }
        }
      }
    }
  }
}

function genEp() {
  // White pawn on the 5th, black pawn just pushed beside it. ep capture wins a rook or mates.
  for (let f = 0; f < 7; f++) {
    for (const side of [1, -1]) {
      const bf = f + side;
      if (bf < 0 || bf > 7) continue;
      const wp = 4 * 8 + f;
      const bp = 4 * 8 + bf;
      const ep = 5 * 8 + bf;
      for (let k = 0; k < 64; k++) {
        if (k === wp || k === bp) continue;
        for (const wk of [0, 7, 8]) {
          if (wk === k || wk === wp || wk === bp) continue;
          for (const heavy of [11, 10]) {
            for (let hs = 0; hs < 64; hs += 3) {
              if ([k, wk, wp, bp, ep].includes(hs)) continue;
              const s = blank();
              s.sq[wp] = 1;
              s.sq[bp] = 7;
              s.sq[k] = 12;
              s.sq[wk] = 6;
              s.sq[hs] = heavy;
              s.ep = ep;
              if (!playable(s)) continue;
              const move = { f: wp, t: ep, p: 0 };
              if (patternCap("ep", 3)) return;
              addTactic("ep", "ep", s, move, hs, 6, [wp, bp, ep, k, wk, hs]);
            }
          }
        }
      }
    }
  }
}

function genCastleMate() {
  // O-O / O-O-O is the only mate. Pawns box the enemy king; a queen covers the rest.
  const wings = [
    { castle: 1, rook: "h1", king: "e1", enemy: "f8", pawns: ["e7", "g7", "h7", "d7"], extras: ["a2", "b2", "c2", "f2", "g2", "h2"] },
    { castle: 2, rook: "a1", king: "e1", enemy: "d8", pawns: ["c7", "e7", "b7", "a7"], extras: ["a2", "b2", "c2", "e2", "f2", "h2"] },
  ];
  const queens = ["h5", "a5", "b4", "c3", "d2", "e2", "g4", "h4", "a4", "b5", "c4", "d3"];
  for (const w of wings) {
    for (const q of queens) {
      if (patternCap("castle", 6)) return;
      const tokens = ["K" + w.king, "R" + w.rook, "Q" + q, "k" + w.enemy, ...w.pawns.map((p) => "p" + p), ...w.extras.map((p) => "P" + p)];
      if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
      const s = place(0, tokens, { castle: w.castle });
      acceptMate(s, 1, "castle", "castle", 6);
      acceptMate(s, 2, "castle", "castle", 6);
    }
  }
}

function genEpMate() {
  for (let f = 0; f < 7; f++) {
    for (const side of [1, -1]) {
      const bf = f + side;
      if (bf < 0 || bf > 7) continue;
      const wp = 4 * 8 + f;
      const bp = 4 * 8 + bf;
      const ep = 5 * 8 + bf;
      for (const k of [ep + 8, ep - 8, ep + 7, ep + 9, ep - 7, ep - 9]) {
        if (k < 0 || k > 63 || k === wp || k === bp) continue;
        if (patternCap("epmate", 6)) return;
        const s = blank();
        s.sq[wp] = 1;
        s.sq[bp] = 7;
        s.sq[k] = 12;
        s.ep = ep;
        s.sq[0] = 6;
        if (s.sq[0] === 12) s.sq[7] = 6;
        for (const p of ["a2", "b2", "c2", "f2", "g2", "h2", "a7", "b7", "h7"]) {
          const sq = algToSq(p);
          if (!s.sq[sq]) s.sq[sq] = (sq >> 3) >= 4 ? 7 : 1;
        }
        if (!playable(s)) continue;
        const mv = legalMoves(s).find((m) => m.f === wp && m.t === ep);
        if (!mv) continue;
        acceptMate(s, 1, "m1", "epmate", 6);
      }
    }
  }
}

function genRichBook(stop) {
  const queens = ["d1", "a4", "h5", "c2", "b3", "e2", "d3", "c4", "f3", "b5", "a5", "h4", "d4", "e4"];
  const knights = ["f3", "c3", "e5", "d5", "h6", "c6", "f6", "e4", "d2", "g5"];
  const bases = [
    ["Kg1", "Rf1", "Ra1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "kg8", "rf8", "pa7", "pb7", "pc7", "pf7", "pg7", "ph7"],
    ["Kg1", "Re1", "Pa2", "Pb2", "Pc2", "Pf2", "Pg2", "Ph2", "kg8", "qd8", "pa7", "pb7", "pf7", "pg7", "ph7", "ra8"],
    ["Kc1", "Rd1", "Pa2", "Pb2", "Pc2", "Pe2", "Pf2", "Pg2", "Ph2", "kc8", "rd8", "pa7", "pb7", "pc7", "pe7", "pf7", "ph7"],
  ];
  for (const base of bases) {
    for (const q of queens) {
      if (stop()) return;
      for (const n of knights) {
        if (stop()) return;
        const tokens = [...base, "Q" + q, "N" + n];
        if (new Set(tokens.map((t) => t.slice(1))).size !== tokens.length) continue;
        const s = place(0, tokens);
        if (!playable(s) || legalMoves(s).length < 4) continue;
        if (acceptMate(s, 1, "m1", "rich1", 22)) continue;
        if (!hasCheck(s)) continue;
        if (acceptMate(s, 2, "m2", "rich2", 18)) continue;
        if (patternCap("rich3", 14)) continue;
        acceptMate(s, 3, "m3", "rich3", 14);
      }
    }
  }
}

function mirrorAll() {
  const extra = [];
  for (let i = 0; i < book.length; i += 3) {
    const p = book[i];
    const s = parseFen(p.fen);
    const n = blank(s.turn ^ 1);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = s.sq[r * 8 + f];
        if (!piece) continue;
        n.sq[(7 - r) * 8 + f] = piece <= 6 ? piece + 6 : piece - 6;
      }
    }
    if (s.ep >= 0) n.ep = ((7 - (s.ep >> 3)) * 8) + (s.ep & 7);
    const moves = p.moves.map(mirrorUci);
    const theme = p.theme;
    const pattern = p.pattern + "-b";
    if (patternCap(pattern, 40)) continue;
    const before = book.length;
    if (p.mateIn) {
      // re-solve so the stored defense is whatever the solver picks for the mirrored side
      acceptMate(n, p.mateIn, theme, pattern, 40);
    } else {
      consider(theme, pattern, n, moves, 0, 40);
    }
    if (book.length > before) extra.push(theme);
  }
  return extra.length;
}

function mirrorUci(u) {
  const map = (sq) => sq[0] + String(9 - Number(sq[1]));
  return map(u.slice(0, 2)) + map(u.slice(2, 4)) + u.slice(4);
}

function trimBook() {
  const per = new Map();
  const keep = new Set();
  for (const p of book) {
    if (!String(p.pattern).endsWith("-b")) continue;
    const n = per.get(p.theme) || 0;
    if (n < 4) {
      keep.add(p);
      per.set(p.theme, n + 1);
    }
  }
  for (let i = book.length - 1; i >= 0; i--) {
    const p = book[i];
    if (String(p.pattern).endsWith("-b") && !keep.has(p)) book.splice(i, 1);
  }
}

function rateAll() {
  const ranges = {
    m1: [520, 1050],
    m2: [880, 1550],
    m3: [1180, 1860],
    fork: [700, 1450],
    ep: [860, 1400],
    pin: [800, 1500],
    skewer: [840, 1520],
    disc: [900, 1560],
    remove: [960, 1600],
    castle: [980, 1500],
    end: [640, 1400],
  };
  const groups = new Map();
  for (const p of book) {
    const s = parseFen(p.fen);
    const legal = legalMoves(s).length;
    let pieces = 0;
    for (const x of s.sq) if (x) pieces++;
    p.diff = legal + pieces * 0.4 + p.spice * 6 + (p.mateIn === 2 ? 4 : 0);
    if (!groups.has(p.theme)) groups.set(p.theme, []);
    groups.get(p.theme).push(p);
  }
  for (const [theme, list] of groups) {
    list.sort((a, b) => a.diff - b.diff || a.fen.localeCompare(b.fen));
    const [lo, hi] = ranges[theme];
    list.forEach((p, i) => {
      const t = list.length === 1 ? 0.5 : i / (list.length - 1);
      p.rating = Math.round(lo + (hi - lo) * t);
    });
  }
  book.sort((a, b) => a.rating - b.rating || a.theme.localeCompare(b.theme) || a.fen.localeCompare(b.fen));
}

function emit() {
  rateAll();
  const lines = book.map((p) => `  ["${p.theme}",${p.rating},${p.mateIn},"${p.fen}","${p.moves.join(" ")}"],`);
  const src = `// Generated by scripts/gen-puzzles.mjs. Every line is engine-verified.\nexport const PUZZLES = [\n${lines.join("\n")}\n];\n`;
  writeFileSync(new URL("../src/puzzles.js", import.meta.url), src);
  const counts = {};
  for (const p of book) counts[p.theme] = (counts[p.theme] || 0) + 1;
  let preview = "";
  for (const p of book) {
    preview += `\n# ${p.theme} ${p.rating} ${p.pattern} ${p.moves.join(" ")}\n${p.fen}\n${ascii(parseFen(p.fen))}\n`;
  }
  writeFileSync(new URL("./puzzle-preview.txt", import.meta.url), preview);
  console.log("puzzles", book.length, counts);
  const patterns = {};
  for (const p of book) patterns[p.pattern] = (patterns[p.pattern] || 0) + 1;
  console.log("patterns", patterns);
}

function seedSpecial() {
  const castles = [
    "8/ppp5/8/8/8/8/PP3Q1P/2k1K2R w K -",
    "8/ppp5/8/8/8/8/PP4QP/2k1K2R w K -",
    "8/ppp5/4Q3/8/8/5k2/PP5P/4K2R w K -",
  ];
  for (const fen of castles) {
    const s = parseFen(fen);
    const line = forcedLine(s, 1);
    if (line) consider("castle", "castle", s, line, 1, 6);
  }
  const e5 = 36, d5 = 35, ep = 43, rook = 4, bk = 60, wk = 6;
  let kept = 0;
  for (let q = 0; q < 64 && kept < 6; q++) {
    for (let kn = 0; kn < 64 && kept < 6; kn++) {
      if (new Set([q, kn, e5, d5, ep, rook, bk, wk]).size < 8) continue;
      const s = blank();
      s.ep = ep;
      s.sq[e5] = 1;
      s.sq[d5] = 7;
      s.sq[rook] = 4;
      s.sq[bk] = 12;
      s.sq[wk] = 6;
      s.sq[q] = 5;
      s.sq[kn] = 2;
      if (!s.sq[51]) s.sq[51] = 7;
      if (!s.sq[53]) s.sq[53] = 7;
      for (const p of [8, 9, 15, 48, 55]) if (!s.sq[p]) s.sq[p] = p >= 48 ? 7 : 1;
      const line = forcedLine(s, 1);
      if (line && line[0] === "e5d6" && consider("m1", "ep", s, line, 1, 8)) kept++;
    }
  }
}

function main() {
  const t0 = Date.now();
  seedSpecial();
  console.log("  seeds", book.length, `${Date.now() - t0}ms`);
  console.log("mate in 1");
  mateBackRank();
  mateSmother();
  mateQueenShelter();
  console.log("  so far", book.length, `${Date.now() - t0}ms`);
  mateArabian();
  console.log("  arabian", book.length, `${Date.now() - t0}ms`);
  mateCorridor();
  mateQueenKing();
  matePromo();
  genCastleMate();
  console.log("  endgame m1", book.length, `${Date.now() - t0}ms`);

  const budget = (ms) => {
    const start = Date.now();
    return () => Date.now() - start > ms;
  };
  console.log("mate in 2");
  mateSmother2();
  console.log("  smother2", book.length, `${Date.now() - t0}ms`);
  mateShelter2(budget(25000));
  console.log("  shelter2", book.length, `${Date.now() - t0}ms`);
  mateQueenRookEdge(budget(12000));
  console.log("  qr2", book.length, `${Date.now() - t0}ms`);
  mateTwoRook(budget(8000));
  console.log("  ladder", book.length, `${Date.now() - t0}ms`);
  genRichBook(budget(45000));
  console.log("  rich", book.length, `${Date.now() - t0}ms`);
  genEpMate();
  console.log("  ep mate", book.length, `${Date.now() - t0}ms`);

  console.log("tactics");
  genForks(budget(20000));
  console.log("  forks", book.length, `${Date.now() - t0}ms`);
  genSkewers(budget(15000));
  console.log("  skewers", book.length, `${Date.now() - t0}ms`);
  genPins(budget(15000));
  console.log("  pins", book.length, `${Date.now() - t0}ms`);
  genDiscSeeds(budget(12000));
  console.log("  disc", book.length, `${Date.now() - t0}ms`);
  genRemove(budget(8000));
  console.log("  remove", book.length, `${Date.now() - t0}ms`);
  genEp();
  console.log("  ep", book.length, `${Date.now() - t0}ms`);

  const mirrored = mirrorAll();
  console.log("mirrored", mirrored);
  trimBook();

  emit();
  console.log("total", `${Date.now() - t0}ms`);
  if (book.length < 80) {
    console.error("Not enough puzzles:", book.length);
    process.exit(1);
  }
}

main();
