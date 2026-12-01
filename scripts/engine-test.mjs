import {
  parseFen, toFen, perft, legalMoves, uciOf, make, unmake,
  isCheckmate, forcesMate, uniqueMateMove, forcedLine, clone,
} from "../src/chess.js";

let failed = 0;
function eq(name, got, want) {
  if (got !== want) {
    console.error(`FAIL ${name}: got ${got}, want ${want}`);
    failed++;
  } else console.log(`ok ${name}`);
}

const PERFTS = [
  ["start", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", [20, 400, 8902, 197281]],
  ["kiwipete", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -", [48, 2039, 97862]],
  ["pos3", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -", [14, 191, 2812, 43238]],
  ["pos4", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]],
  ["pos5", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]],
];

for (const [name, fen, counts] of PERFTS) {
  const s = parseFen(fen);
  const before = toFen(s);
  for (let d = 1; d <= counts.length; d++) {
    const t = Date.now();
    const n = perft(s, d);
    eq(`${name} d${d}`, n, counts[d - 1]);
    if (d >= 3) console.log(`  ${Date.now() - t}ms`);
  }
  eq(`${name} restore`, toFen(s), before);
}

const pin = parseFen("4r3/8/8/8/8/8/4N3/4K3 w - - 0 1");
const pinMoves = legalMoves(pin).map(uciOf);
eq("pinned knight has no moves", pinMoves.some((m) => m[0] === "e" && m[1] === "2" && m !== "e2e3" && m !== "e2e4" && m.startsWith("e2") && m[3] !== "1") ? "moved" : "stuck", "stuck");
eq("pinned knight count", String(pinMoves.filter((m) => m.startsWith("e2")).length), "0");

const mate = parseFen("6k1/5ppp/8/8/8/8/8/4R2K w - - 0 1");
eq("back rank mate fen", isCheckmate(parseFen("6k1/5ppp/8/8/8/8/8/4R2K w - - 0 1")) ? "already" : "notyet", "notyet");
const mm = uniqueMateMove(mate, 1);
eq("back rank move", mm && uciOf(mm), "e1e8");
{
  const s = clone(mate);
  make(s, mm);
  eq("back rank is mate", isCheckmate(s), true);
}
eq("back rank forces 1", forcesMate(mate, 1), true);
eq("back rank line", (forcedLine(mate, 1) || []).join(" "), "e1e8");

const ep = parseFen("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3");
eq("ep generated", legalMoves(ep).map(uciOf).includes("e5d6"), true);
{
  const s = clone(ep);
  const m = legalMoves(s).find((x) => uciOf(x) === "e5d6");
  make(s, m);
  eq("ep captured pawn", s.sq[35] === 0 && s.sq[43] !== 0, true);
}

const castle = parseFen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
const cu = legalMoves(castle).map(uciOf);
eq("castle both", cu.includes("e1g1") && cu.includes("e1c1"), true);
const noCastle = parseFen("r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1");
eq("no rights", legalMoves(noCastle).map(uciOf).some((m) => m === "e1g1"), false);
const through = parseFen("4k3/8/8/8/8/8/8/R3K2r w KQ - 0 1");
eq("no castle through check", legalMoves(through).map(uciOf).includes("e1g1"), false);

const smoth = parseFen("6rk/6pp/8/4N3/8/8/8/6K1 w - - 0 1");
eq("smothered move", (forcedLine(smoth, 1) || []).join(" "), "e5f7");

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nengine ok");
