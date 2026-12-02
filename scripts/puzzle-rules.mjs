import {
  parseFen, clone, legalMoves, make, sameMove, uciOf, uciToMove,
  isCheckmate, inCheck, forcesMate, uniqueMateMove, scoreAll, evalSTM,
  materialWhite, VAL, findKing, fileOf, rankOf, kindOf,
} from "../src/chess.js";

export function playable(s) {
  let wk = 0, bk = 0, pieces = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.sq[i];
    if (!p) continue;
    pieces++;
    if (p === 6) wk++;
    else if (p === 12) bk++;
    else if ((p === 1 || p === 7) && (rankOf(i) === 0 || rankOf(i) === 7)) return null;
  }
  if (wk !== 1 || bk !== 1) return null;
  const a = findKing(s, 0), b = findKing(s, 1);
  if (Math.abs(fileOf(a) - fileOf(b)) <= 1 && Math.abs(rankOf(a) - rankOf(b)) <= 1) return null;
  if (inCheck(s, s.turn ^ 1)) return null;
  return pieces;
}

/** Returns null when the puzzle is sound, otherwise a short reason. */
export function checkPuzzle(p) {
  const s = parseFen(p.fen);
  const pieces = playable(s);
  if (!pieces) return "illegal position";
  if (pieces > 26) return "too crowded";
  const ucis = p.moves;
  if (!ucis?.length) return "no moves";
  const moves = ucis.map(uciToMove);
  const legal0 = legalMoves(s);
  if (legal0.length < 2) return "no choice";

  if (p.theme === "defend") {
    const scored = scoreAll(s, 3);
    const mine = scored.scored.find((x) => uciOf(x.m) === ucis[0]);
    if (!mine) return "defend missing";
    if (legal0.length < 2) return "no choice";
    if (scored.scored.some((x) => uciOf(x.m) !== ucis[0] && x.sc >= mine.sc - 2)) return "defend not unique";
    if (!(scored.second < -2000 || mine.sc >= scored.second + 4)) return "defend too soft";
    if (!legal0.some((m) => sameMove(m, moves[0]))) return "defend illegal";
    return null;
  }

  if (p.mateIn > 0) {
    if (p.mateIn < 1 || p.mateIn > 3) return "bad mate distance";
    if (ucis.length !== p.mateIn * 2 - 1) return "mate line length";
    if (p.mateIn > 1 && forcesMate(s, p.mateIn - 1)) return "shorter mate";
    const uniq = uniqueMateMove(s, p.mateIn);
    if (!uniq || uciOf(uniq) !== ucis[0]) return "mate not unique";
    const cur = clone(s);
    for (let i = 0; i < moves.length; i++) {
      if (!legalMoves(cur).some((m) => sameMove(m, moves[i]))) return `illegal ${ucis[i]}`;
      if (i % 2 === 1) {
        const before = clone(cur);
        make(before, moves[i]);
        const left = p.mateIn - (i + 1) / 2;
        if (left > 0 && !forcesMate(before, left)) return "defense escapes";
      }
      make(cur, moves[i]);
      if (i % 2 === 0 && i < moves.length - 1 && isCheckmate(cur)) return "mated too soon";
    }
    if (!isCheckmate(cur)) return "not checkmate";
    if (p.mateIn > 1) {
      const after = clone(s);
      make(after, moves[0]);
      for (const r of legalMoves(after)) {
        const n = clone(after);
        make(n, r);
        if (!isCheckmate(n) && !forcesMate(n, p.mateIn - 1)) return "unforced";
      }
    }
    return null;
  }

  if (ucis.length !== 1 && ucis.length !== 3) return "tactic line length";
  const stand = evalSTM(s);
  const scored = scoreAll(s, 4);
  const mine = scored.scored.find((x) => uciOf(x.m) === ucis[0]);
  if (!mine) return "move missing";
  if (scored.scored.some((x) => uciOf(x.m) !== ucis[0] && x.sc >= mine.sc - 1)) return "not unique";
  if (mine.sc < 9000 && mine.sc < stand + 3) return "gain too small";
  const firstCap = VAL[s.sq[moves[0].t]] || 0;
  if (firstCap >= 5 && p.theme !== "remove") return "opens on a heavy capture";
  const castle = kindOf(s.sq[moves[0].f]) === 6 && Math.abs((moves[0].t & 7) - (moves[0].f & 7)) === 2;
  if (kindOf(s.sq[moves[0].f]) === 6 && !castle) return "king move tactic";

  const cur = clone(s);
  for (let i = 0; i < moves.length; i++) {
    if (!legalMoves(cur).some((m) => sameMove(m, moves[i]))) return `illegal ${ucis[i]}`;
    if (i === 1) {
      const options = scoreAll(cur, 3);
      const reply = options.scored.find((x) => uciOf(x.m) === ucis[i]);
      if (!reply) return "reply missing";
      if (reply.sc < options.bestSc - 1) return "reply is a blunder";
    }
    if (i === 2) {
      const options = scoreAll(cur, 2);
      const mv = options.scored.find((x) => uciOf(x.m) === ucis[i]);
      if (!mv) return "second missing";
      if (mv.sc < options.bestSc - 1) return "second not best";
    }
    make(cur, moves[i]);
  }
  if (isCheckmate(cur)) return null;
  const swing = materialSwing(s, cur);
  if (swing < 3 && mine.sc < 9000) return "line does not win";
  return null;
}

function materialSwing(start, after) {
  const sign = start.turn === 0 ? 1 : -1;
  return sign * (materialWhite(after) - materialWhite(start));
}
