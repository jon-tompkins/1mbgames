# Pocket Mate

An offline tactics game: 816 verified puzzles, from mate in one through mate in three, plus forks, pins, deflections, decoys, and defensive only-moves. No accounts, no network, no engine download. The build is one HTML file.

## Play locally

```bash
npm install
npm run build
npm run preview
```

Open the preview URL. `npm run dev` serves the unbundled source on port 8734.

## Checks

```bash
npm test
```

That runs the chess perft suite and re-checks every puzzle. Mates need a unique first move and a forced line. Tactical puzzles need a unique best move that wins material. Defensive puzzles need one save that is clearly better than every alternative.

`npm run build` inlines the app into `dist/index.html`, fails if the uncompressed dist is over 1,048,576 bytes or more than 64 files, and writes `submission.zip` with `index.html` at the zip root.

## Notes

Play, Puzzle rush (3 minutes, 3 strikes), and Stats are the three modes. Progress (rating, streak, solved puzzles, rush best, settings) is stored in `localStorage` under `pocket-mate-2`. If storage throws, the same data stays in memory for the session. Sound starts on the first tap or key.
