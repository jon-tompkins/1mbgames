# Assumptions

- Title: **Pocket Mate**. Built for Jonto to play on an iPhone and on a desktop, including a 350×480 iframe. Not submitted to 1mbgame.com.
- **205 puzzles**, sorted by a difficulty rating. Every line is checked by `scripts/verify-puzzles.mjs` before a build succeeds: the moves are legal, mate puzzles are forced with a unique first move (no shorter mate), and tactical puzzles are the only move a 4-ply search ranks as a real material win. Opponent replies in the line are among the defender's best tries and are played automatically.

| Theme | Count | Where it shows up |
| --- | ---: | --- |
| Mate in 1 | 62 | Mate in 1. Eight of these are en passant mates. |
| Mate in 2 | 43 | Mate in 2 |
| Mate in 3 | 4 | Mate in 3 |
| Fork | 20 | Forks |
| Pin | 16 | Pins & Skewers |
| Skewer | 16 | Pins & Skewers |
| Discovery | 13 | Pins & Skewers |
| Remove the guard | 11 | Pins & Skewers |
| Castling | 3 | Endgames |
| Endgame | 17 | Endgames |

- Positions are composed and proved by this project's move generator. The generator matches standard perft (start position, Kiwipete, and the usual castling, en passant, and promotion suites). Nothing was copied from a puzzle database.
- Bare king-and-queen studies were dropped. A puzzle has to carry pawns and enough pieces to look like a game, except the three castling mates, which are small studies where castling is the only mate.
- Play is adaptive Elo from 800. Warmup, Club, and Sharp are rating bands. Stars, streak, daily puzzle, and solved progress are stored under `pocket-mate-2`. `localStorage` is inside try/catch with an in-memory fallback. `sessionStorage` is not used.
- Hint highlights the piece, then the square. Retry restarts the puzzle. Solution plays the line.
- Queen, rook, and bishop moves are drawn as rays instead of a dot on every square. Knights, kings, and pawns still use small dots. Captures use rings.
- The shipping file is one inlined `index.html` so it runs in `sandbox="allow-scripts allow-pointer-lock"` without CORS. Uncompressed size **58,494 bytes**. Headroom **990,082 bytes** under 1,048,576.
