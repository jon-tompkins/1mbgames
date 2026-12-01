# Assumptions

- Title: **Pocket Mate**. A tactics game for Jonto, aimed at an iPhone and a desktop window, including a 350×480 iframe.
- Not submitted to 1mbgame.com.
- Puzzle count: **143**, all white or black to move.

| Theme | Count | Pack |
| --- | ---: | --- |
| Mate in 1 | 34 | Mate in 1 |
| Mate in 2 | 26 | Mate in 2 |
| Fork | 18 | Forks |
| Pin | 14 | Pins & Skewers |
| Skewer | 14 | Pins & Skewers |
| Discovery | 12 | Pins & Skewers |
| Remove the guard | 10 | Pins & Skewers |
| Endgame | 15 | Endgames |

- Positions were composed by this project (pattern generators for back-rank mates, smothered mates, Arabian mates, queen mates, knight forks, skewers, pins, discovered checks, removal of the defender, and king-and-queen / two-rook endgames). Nothing was copied from a puzzle database.
- Every puzzle is checked by `scripts/verify-puzzles.mjs` against `src/chess.js` before a build succeeds. The move generator matches standard perft positions (start, Kiwipete, and the usual ep / promotion / castling suites).
- Mates: the first move is the only one that forces mate in the stated number, no shorter mate exists, and every defense still loses. Later moves in a mate in two may be any mating move.
- Tactics: the first move is the only one a 4-ply material search ranks strictly best, and it wins at least a minor piece. The stored reply is one of the defender's best tries. A second attacking move may be any move that keeps that win, so two ways to take the loose piece both count.
- The rules engine implements all piece moves, check, castling, en passant, and promotion. This book did not need a castling or en passant puzzle; the generators did not find one that was both unique and clean, so those rules stay in the engine for legal-move dots and wrong-move checks.
- Rating is a simple Elo, starting at 800, K=40 for the first 15 puzzles and 24 after. Three stars score 1, two score 0.65, one scores 0.35, give-up scores 0.
- Stars: start at 3. A wrong try, a hint, or running past the timer each costs one, down to a floor of 1 if you still solve it. Give up scores 0 and plays the line.
- Daily puzzle is a hash of the local date. The daily streak counts consecutive local days.
- Sound is procedural Web Audio, unlocked on the first pointer or key. Storage uses `localStorage` inside try/catch and falls back to memory, including inside an opaque iframe.
- Built dist is a single `index.html` (CSS and JS inlined) so the page runs in `sandbox="allow-scripts allow-pointer-lock"` without CORS. Uncompressed size of that file, and of the payload inside `submission.zip`, is **50,767 bytes** (limit 1,048,576). One file.
