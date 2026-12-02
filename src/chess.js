/** Tiny chess rules for puzzle play. Mutable board, make/unmake. */

export const VAL = [0, 1, 3, 3, 5, 9, 0, 1, 3, 3, 5, 9, 0];

const WK = 1, WQ = 2, BK = 4, BQ = 8;
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const BISH = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const PROMO = { n: 2, b: 3, r: 4, q: 5 };
const PROMO_CH = ["", "", "n", "b", "r", "q"];

export function fileOf(sq) { return sq & 7; }
export function rankOf(sq) { return sq >> 3; }
export function colorOf(p) { return p === 0 ? -1 : p <= 6 ? 0 : 1; }
export function kindOf(p) { return p <= 6 ? p : p - 6; }

export function parseFen(fen) {
  const parts = fen.trim().split(/\s+/);
  const sq = new Array(64).fill(0);
  const rows = parts[0].split("/");
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= "1" && ch <= "8") f += ch.charCodeAt(0) - 48;
      else {
        sq[(7 - r) * 8 + f] = pieceCode(ch);
        f++;
      }
    }
  }
  let castle = 0;
  for (const ch of parts[2] || "-") {
    if (ch === "K") castle |= WK;
    else if (ch === "Q") castle |= WQ;
    else if (ch === "k") castle |= BK;
    else if (ch === "q") castle |= BQ;
  }
  let ep = -1;
  if (parts[3] && parts[3] !== "-") ep = algToSq(parts[3]);
  return { sq, turn: parts[1] === "b" ? 1 : 0, castle, ep };
}

export function toFen(s) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = s.sq[r * 8 + f];
      if (!p) empty++;
      else {
        if (empty) { row += empty; empty = 0; }
        row += pieceChar(p);
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  let castle = "";
  if (s.castle & WK) castle += "K";
  if (s.castle & WQ) castle += "Q";
  if (s.castle & BK) castle += "k";
  if (s.castle & BQ) castle += "q";
  if (!castle) castle = "-";
  const ep = s.ep >= 0 ? sqToAlg(s.ep) : "-";
  return `${rows.join("/")} ${s.turn === 0 ? "w" : "b"} ${castle} ${ep}`;
}

export function clone(s) {
  return { sq: s.sq.slice(), turn: s.turn, castle: s.castle, ep: s.ep };
}

export function algToSq(a) {
  return (a.charCodeAt(0) - 97) + (a.charCodeAt(1) - 49) * 8;
}

export function sqToAlg(sq) {
  return String.fromCharCode(97 + (sq & 7)) + String.fromCharCode(49 + (sq >> 3));
}

export function uciOf(m) {
  return sqToAlg(m.f) + sqToAlg(m.t) + (m.p ? PROMO_CH[m.p] : "");
}

export function uciToMove(u) {
  return {
    f: algToSq(u.slice(0, 2)),
    t: algToSq(u.slice(2, 4)),
    p: u.length > 4 ? PROMO[u[4]] || 0 : 0,
  };
}

export function sameMove(a, b) {
  return a.f === b.f && a.t === b.t && (a.p || 0) === (b.p || 0);
}

function pieceCode(ch) {
  const i = "PNBRQK".indexOf(ch.toUpperCase());
  const code = i + 1;
  return ch === ch.toUpperCase() ? code : code + 6;
}

function pieceChar(p) {
  const ch = "PNBRQK"[kindOf(p) - 1];
  return p <= 6 ? ch : ch.toLowerCase();
}

function onBoard(f, r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }

export function findKing(s, color) {
  const target = color === 0 ? 6 : 12;
  for (let i = 0; i < 64; i++) if (s.sq[i] === target) return i;
  return -1;
}

export function isAttacked(s, sq, by) {
  const f = sq & 7;
  const r = sq >> 3;
  const pawnDir = by === 0 ? 1 : -1;
  for (const df of [-1, 1]) {
    const nf = f + df;
    const nr = r - pawnDir;
    if (onBoard(nf, nr)) {
      const p = s.sq[nr * 8 + nf];
      if (p && colorOf(p) === by && kindOf(p) === 1) return true;
    }
  }
  for (const [df, dr] of KNIGHT) {
    const nf = f + df, nr = r + dr;
    if (!onBoard(nf, nr)) continue;
    const p = s.sq[nr * 8 + nf];
    if (p && colorOf(p) === by && kindOf(p) === 2) return true;
  }
  for (const [df, dr] of KING) {
    const nf = f + df, nr = r + dr;
    if (!onBoard(nf, nr)) continue;
    const p = s.sq[nr * 8 + nf];
    if (p && colorOf(p) === by && kindOf(p) === 6) return true;
  }
  if (rayHit(s, f, r, BISH, by, 3)) return true;
  if (rayHit(s, f, r, ROOK, by, 4)) return true;
  return false;
}

function rayHit(s, f, r, deltas, by, sliderKind) {
  for (const [df, dr] of deltas) {
    let nf = f + df, nr = r + dr;
    while (onBoard(nf, nr)) {
      const p = s.sq[nr * 8 + nf];
      if (p) {
        if (colorOf(p) === by) {
          const k = kindOf(p);
          if (k === 5 || k === sliderKind) return true;
        }
        break;
      }
      nf += df;
      nr += dr;
    }
  }
  return false;
}

export function inCheck(s, color = s.turn) {
  const k = findKing(s, color);
  if (k < 0) return true;
  return isAttacked(s, k, color ^ 1);
}

function addSlider(s, sq, deltas, us, out) {
  const f = sq & 7, r = sq >> 3;
  for (const [df, dr] of deltas) {
    let nf = f + df, nr = r + dr;
    while (onBoard(nf, nr)) {
      const to = nr * 8 + nf;
      const p = s.sq[to];
      if (!p) out.push({ f: sq, t: to, p: 0 });
      else {
        if (colorOf(p) !== us) out.push({ f: sq, t: to, p: 0 });
        break;
      }
      nf += df;
      nr += dr;
    }
  }
}

function pseudoMoves(s) {
  const us = s.turn;
  const out = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = s.sq[sq];
    if (!p || colorOf(p) !== us) continue;
    const k = kindOf(p);
    const f = sq & 7, r = sq >> 3;
    if (k === 1) {
      const dir = us === 0 ? 1 : -1;
      const start = us === 0 ? 1 : 6;
      const promo = us === 0 ? 7 : 0;
      const rf = r + dir;
      if (onBoard(f, rf) && !s.sq[rf * 8 + f]) {
        const to = rf * 8 + f;
        pushPawn(out, sq, to, rf === promo);
        if (r === start) {
          const r2 = r + dir * 2;
          if (!s.sq[r2 * 8 + f]) out.push({ f: sq, t: r2 * 8 + f, p: 0 });
        }
      }
      for (const df of [-1, 1]) {
        const nf = f + df;
        if (!onBoard(nf, rf)) continue;
        const to = rf * 8 + nf;
        if (s.sq[to] && colorOf(s.sq[to]) !== us) pushPawn(out, sq, to, rf === promo);
        else if (to === s.ep) pushPawn(out, sq, to, false);
      }
    } else if (k === 2) {
      for (const [df, dr] of KNIGHT) {
        const nf = f + df, nr = r + dr;
        if (!onBoard(nf, nr)) continue;
        const to = nr * 8 + nf;
        if (!s.sq[to] || colorOf(s.sq[to]) !== us) out.push({ f: sq, t: to, p: 0 });
      }
    } else if (k === 3) addSlider(s, sq, BISH, us, out);
    else if (k === 4) addSlider(s, sq, ROOK, us, out);
    else if (k === 5) addSlider(s, sq, KING, us, out);
    else if (k === 6) {
      for (const [df, dr] of KING) {
        const nf = f + df, nr = r + dr;
        if (!onBoard(nf, nr)) continue;
        const to = nr * 8 + nf;
        if (!s.sq[to] || colorOf(s.sq[to]) !== us) out.push({ f: sq, t: to, p: 0 });
      }
      const home = us === 0 ? 4 : 60;
      if (sq === home && !isAttacked(s, sq, us ^ 1)) {
        const ks = us === 0 ? WK : BK;
        const qs = us === 0 ? WQ : BQ;
        if (s.castle & ks) {
          const step = home + 1, dest = home + 2, rook = home + 3;
          if (!s.sq[step] && !s.sq[dest] && s.sq[rook]
            && colorOf(s.sq[rook]) === us && kindOf(s.sq[rook]) === 4
            && !isAttacked(s, step, us ^ 1) && !isAttacked(s, dest, us ^ 1)) {
            out.push({ f: sq, t: dest, p: 0 });
          }
        }
        if (s.castle & qs) {
          const step = home - 1, dest = home - 2, far = home - 3, rook = home - 4;
          if (!s.sq[step] && !s.sq[dest] && !s.sq[far] && s.sq[rook]
            && colorOf(s.sq[rook]) === us && kindOf(s.sq[rook]) === 4
            && !isAttacked(s, step, us ^ 1) && !isAttacked(s, dest, us ^ 1)) {
            out.push({ f: sq, t: dest, p: 0 });
          }
        }
      }
    }
  }
  return out;
}

function pushPawn(out, f, t, promo) {
  if (promo) {
    out.push({ f, t, p: 5 }, { f, t, p: 4 }, { f, t, p: 3 }, { f, t, p: 2 });
  } else out.push({ f, t, p: 0 });
}

export function make(s, m) {
  const undo = { cap: s.sq[m.t], castle: s.castle, ep: s.ep, capSq: -1 };
  const p = s.sq[m.f];
  const k = kindOf(p);
  const us = s.turn;
  s.sq[m.f] = 0;
  if (k === 1 && m.t === s.ep) {
    const cs = m.t + (us === 0 ? -8 : 8);
    undo.cap = s.sq[cs];
    undo.capSq = cs;
    s.sq[cs] = 0;
  }
  if (k === 6 && Math.abs((m.t & 7) - (m.f & 7)) === 2) {
    const rf = m.t > m.f ? m.t + 1 : m.t - 2;
    const rt = m.t > m.f ? m.t - 1 : m.t + 1;
    s.sq[rt] = s.sq[rf];
    s.sq[rf] = 0;
    undo.rookFrom = rf;
    undo.rookTo = rt;
  }
  s.sq[m.t] = m.p ? (us === 0 ? m.p : m.p + 6) : p;
  let castle = s.castle;
  if (m.f === 4 || m.t === 4) castle &= ~3;
  if (m.f === 60 || m.t === 60) castle &= ~12;
  if (m.f === 0 || m.t === 0) castle &= ~WQ;
  if (m.f === 7 || m.t === 7) castle &= ~WK;
  if (m.f === 56 || m.t === 56) castle &= ~BQ;
  if (m.f === 63 || m.t === 63) castle &= ~BK;
  if (k === 6) {
    if (us === 0) castle &= ~3;
    else castle &= ~12;
  }
  if (k === 4) {
    if (m.f === 0) castle &= ~WQ;
    if (m.f === 7) castle &= ~WK;
    if (m.f === 56) castle &= ~BQ;
    if (m.f === 63) castle &= ~BK;
  }
  s.castle = castle;
  s.ep = -1;
  if (k === 1 && Math.abs(m.t - m.f) === 16) s.ep = (m.f + m.t) >> 1;
  s.turn ^= 1;
  return undo;
}

export function unmake(s, m, u) {
  s.turn ^= 1;
  const us = s.turn;
  if (u.rookFrom != null) {
    s.sq[u.rookFrom] = s.sq[u.rookTo];
    s.sq[u.rookTo] = 0;
  }
  s.sq[m.f] = m.p ? (us === 0 ? 1 : 7) : s.sq[m.t];
  s.sq[m.t] = u.capSq >= 0 ? 0 : u.cap;
  if (u.capSq >= 0) s.sq[u.capSq] = u.cap;
  s.castle = u.castle;
  s.ep = u.ep;
}

export function legalMoves(s) {
  const pseudo = pseudoMoves(s);
  const out = [];
  for (const m of pseudo) {
    const u = make(s, m);
    const bad = inCheck(s, s.turn ^ 1);
    unmake(s, m, u);
    if (!bad) out.push(m);
  }
  return out;
}

export function isCheckmate(s) {
  return inCheck(s) && legalMoves(s).length === 0;
}

export function isStalemate(s) {
  return !inCheck(s) && legalMoves(s).length === 0;
}

export function perft(s, depth) {
  if (depth === 0) return 1;
  const ms = legalMoves(s);
  if (depth === 1) return ms.length;
  let n = 0;
  for (const m of ms) {
    const u = make(s, m);
    n += perft(s, depth - 1);
    unmake(s, m, u);
  }
  return n;
}

function orderForMate(s, ms) {
  const ranked = [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const cap = s.sq[m.t] ? 2 : 0;
    const u = make(s, m);
    const chk = inCheck(s) ? 5 : 0;
    unmake(s, m, u);
    ranked.push({ m, k: cap + chk });
  }
  ranked.sort((a, b) => b.k - a.k);
  const out = [];
  for (let i = 0; i < ranked.length; i++) out.push(ranked[i].m);
  return out;
}

/** Side to move forces checkmate within `movesLeft` of their own moves. */
export function forcesMate(s, movesLeft) {
  const ms = orderForMate(s, legalMoves(s));
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const u = make(s, m);
    let ok = false;
    if (isCheckmate(s)) ok = true;
    else if (movesLeft > 1) {
      const replies = legalMoves(s);
      if (replies.length) {
        ok = true;
        for (let j = 0; j < replies.length; j++) {
          const u2 = make(s, replies[j]);
          if (!forcesMate(s, movesLeft - 1)) { ok = false; unmake(s, replies[j], u2); break; }
          unmake(s, replies[j], u2);
        }
      }
    }
    unmake(s, m, u);
    if (ok) return true;
  }
  return false;
}

/** The only move that forces mate within movesLeft, or null. */
export function uniqueMateMove(s, movesLeft) {
  const ms = orderForMate(s, legalMoves(s));
  let found = null;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const u = make(s, m);
    let ok = false;
    if (isCheckmate(s)) ok = true;
    else if (movesLeft > 1) {
      const replies = legalMoves(s);
      if (replies.length) {
        ok = true;
        for (let j = 0; j < replies.length; j++) {
          const u2 = make(s, replies[j]);
          if (!forcesMate(s, movesLeft - 1)) { ok = false; unmake(s, replies[j], u2); break; }
          unmake(s, replies[j], u2);
        }
      }
    }
    unmake(s, m, u);
    if (ok) {
      if (found) return null;
      found = m;
    }
  }
  return found;
}

/**
 * Line for a mate whose first move is the only one that forces mate in
 * `movesLeft`. Later attacker moves may be one of several mates.
 * Returns null when move 1 is not a unique mate-in-N (N = movesLeft).
 * Mate-in-1 answers are rejected when movesLeft > 1.
 */
export function forcedLine(s, movesLeft) {
  if (movesLeft > 1 && forcesMate(s, movesLeft - 1)) return null;
  const root = uniqueMateMove(s, movesLeft);
  if (!root) return null;
  const line = [];
  function fill(left) {
    const ms = legalMoves(s);
    for (const m of ms) {
      const u = make(s, m);
      if (isCheckmate(s)) {
        line.push(uciOf(m));
        unmake(s, m, u);
        return true;
      }
      if (left > 1) {
        const replies = legalMoves(s);
        if (!replies.length) { unmake(s, m, u); continue; }
        let all = true;
        let sample = null;
        let sampleUndo = null;
        for (const r of replies) {
          const u2 = make(s, r);
          if (!forcesMate(s, left - 1)) {
            all = false;
            unmake(s, r, u2);
            break;
          }
          if (!sample) { sample = r; sampleUndo = u2; }
          else unmake(s, r, u2);
        }
        if (all && sample) {
          line.push(uciOf(m), uciOf(sample));
          const ok = fill(left - 1);
          unmake(s, sample, sampleUndo);
          unmake(s, m, u);
          if (ok) return true;
          line.pop();
          line.pop();
          continue;
        }
      }
      unmake(s, m, u);
    }
    return false;
  }
  line.push(uciOf(root));
  const u = make(s, root);
  let ok = isCheckmate(s);
  if (!ok) {
    const replies = legalMoves(s);
    for (const r of replies) {
      const u2 = make(s, r);
      if (!forcesMate(s, movesLeft - 1)) { unmake(s, r, u2); continue; }
      line.push(uciOf(r));
      ok = fill(movesLeft - 1);
      if (ok) { unmake(s, r, u2); break; }
      line.pop();
      unmake(s, r, u2);
    }
  }
  unmake(s, root, u);
  return ok ? line : null;
}

/** Best immediate punishment: a capture or a check. */
export function punishment(s) {
  const ms = legalMoves(s);
  let best = null;
  let bestV = 0;
  for (const m of ms) {
    const cap = VAL[s.sq[m.t]] || 0;
    const u = make(s, m);
    const chk = inCheck(s) ? 1 : 0;
    const mate = chk && legalMoves(s).length === 0 ? 1 : 0;
    unmake(s, m, u);
    const v = mate * 100 + cap * 10 + chk;
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}

export function materialWhite(s) {
  let w = 0, b = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.sq[i];
    if (!p) continue;
    if (p <= 6) w += VAL[p];
    else b += VAL[p];
  }
  return w - b;
}

export function evalSTM(s) {
  const d = materialWhite(s);
  return s.turn === 0 ? d : -d;
}

function negamax(s, depth, alpha, beta) {
  const ms = legalMoves(s);
  if (ms.length === 0) return inCheck(s) ? -9000 - depth : 0;
  if (depth === 0) return evalSTM(s);
  let best = -30000;
  for (let i = 0; i < ms.length; i++) {
    let pick = i;
    let bestCap = VAL[s.sq[ms[i].t]] || 0;
    for (let j = i + 1; j < ms.length; j++) {
      const v = VAL[s.sq[ms[j].t]] || 0;
      if (v > bestCap) { bestCap = v; pick = j; }
    }
    if (pick !== i) { const tmp = ms[i]; ms[i] = ms[pick]; ms[pick] = tmp; }
    const m = ms[i];
    const u = make(s, m);
    const sc = -negamax(s, depth - 1, -beta, -alpha);
    unmake(s, m, u);
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  return best;
}

/** Every legal move scored from the side to move (higher is better). */
export function scoreAll(s, depth = 4) {
  const ms = legalMoves(s);
  const scored = [];
  let bestSc = -99999;
  let second = -99999;
  let best = null;
  for (const m of ms) {
    const sc = tacticalScore(s, m, depth);
    scored.push({ m, sc });
    if (sc > bestSc) {
      second = bestSc;
      bestSc = sc;
      best = m;
    } else if (sc > second) second = sc;
  }
  return { best, bestSc, second, scored };
}

/** Attacker score after `move`, searching `depth` plies from the current position (move included). */
export function tacticalScore(s, move, depth = 4) {
  const u = make(s, move);
  let sc;
  if (isCheckmate(s)) sc = 9500;
  else if (legalMoves(s).length === 0) sc = 0;
  else sc = -negamax(s, depth - 1, -30000, 30000);
  unmake(s, move, u);
  return sc;
}

export function ascii(s) {
  const lines = [];
  for (let r = 7; r >= 0; r--) {
    let row = `${r + 1} `;
    for (let f = 0; f < 8; f++) {
      const p = s.sq[r * 8 + f];
      row += p ? pieceChar(p) : ".";
      row += " ";
    }
    lines.push(row);
  }
  lines.push("  a b c d e f g h");
  lines.push(s.turn === 0 ? "w" : "b");
  return lines.join("\n");
}
