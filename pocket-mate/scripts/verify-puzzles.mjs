import { PUZZLES } from "../src/puzzles.js";
import { checkPuzzle } from "./puzzle-rules.mjs";
import { parseFen, ascii } from "../src/chess.js";

const counts = {};
let failed = 0;
const fens = new Set();
for (let i = 0; i < PUZZLES.length; i++) {
  const [theme, rating, mateIn, fen, moves] = PUZZLES[i];
  counts[theme] = (counts[theme] || 0) + 1;
  if (fens.has(fen)) {
    console.error("duplicate", fen);
    failed++;
  }
  fens.add(fen);
  const err = checkPuzzle({ theme, rating, mateIn, fen, moves: moves.split(" ") });
  if (err) {
    failed++;
    console.error(`#${i} ${theme} ${fen} ${moves} -> ${err}`);
    console.error(ascii(parseFen(fen)));
  }
}
console.log(`verified ${PUZZLES.length - failed}/${PUZZLES.length}`);
console.log(counts);
if (failed) process.exit(1);
