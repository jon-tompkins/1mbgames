# Assumptions

- Title: **Pocket Mate**. Built for Jonto to play on an iPhone and on a desktop, including a 350×480 iframe. Not submitted to 1mbgame.com.
- **816 puzzles**, every one accepted by `scripts/verify-puzzles.mjs` (816/816). Ratings run from 520 to 1900: 146 under 900, 320 from 900 to 1249, 278 from 1250 to 1599, and 72 from 1600 to 1900.
- Mate distance, counted from the `mateIn` field rather than the theme label: **332 mate-in-1, 313 mate-in-2, 83 mate-in-3**, plus 88 non-mate tactics. A back-rank or smothered position still shows up in the Mate in 1, 2, or 3 pack that matches its length.

| Theme | Verified | What the label means |
| --- | ---: | --- |
| Back rank | 170 | The mating piece lands on the king's back rank. |
| Smothered | 151 | A knight mates a king boxed into a corner. |
| Mate in 2 | 165 | Mate in two that did not match a more specific pattern. |
| Deflection | 99 | A defender is pulled onto the square just played. |
| Decoy | 91 | The king is the piece pulled onto that square. |
| Mate in 1 | 46 | Mate in one without a more specific pattern. |
| Fork | 20 | One piece attacks two targets. |
| Pin | 16 | A piece is pinned to something behind it. |
| Skewer | 16 | A line attack through a more valuable piece. |
| Discovery | 13 | The moving piece uncovers a check or an attack. |
| Defense | 12 | Side to move is in check, and one save is clearly best. |
| Remove the guard | 11 | The first move takes the piece that was holding the position. |
| Promotion | 3 | The mating move is a promotion. |
| Castling | 3 | Castling is the only mate. These three are small studies. |

- Positions are composed and proved by this project's move generator. The generator matches standard perft. Nothing was copied from a puzzle database. Longer mates were grown from proved positions by adding one pawn beside an existing pawn, then kept only when the same mate was still unique and forced. Theme labels come from the geometry of the verified line.
- Zwischenzug did not survive that filter. The candidates either tied a simpler capture or were already mate in one, so they were left out rather than mislabeled. Deflection and decoy are the in-between ideas that did verify.
- Play is adaptive Elo from 800, with Warmup, Club, and Sharp bands. Puzzle rush is a second mode: 3 minutes, 3 strikes, no hints. Stats shows a rating graph and solved counts by theme. The title screen plays a live mate-in-2. Pieces slide, captures pop, check flashes the king, and a solve drops confetti with the rating change.
- Stars, streak, daily puzzle, rush best, and solved progress are stored under `pocket-mate-2`. Both `localStorage` calls sit in try/catch with an in-memory fallback. `sessionStorage` is not used.
- Queen, rook, and bishop moves are drawn as rays. Knights, kings, and pawns use small dots. Captures use rings.
- The shipping file is one inlined `index.html` so it runs in `sandbox="allow-scripts allow-pointer-lock"` without CORS. Uncompressed size **110,177 bytes**. Headroom **938,399 bytes** under 1,048,576. sha256 of `submission.zip`: `bee6542770f29cf8105681423f7b3b42e872fda85ac13b4b2715e71af24f7cb3`.
