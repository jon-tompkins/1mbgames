# Pocket Mate

A pocket tactics game: mates in one, two, and three, plus forks, pins, skewers, discoveries, and a few castling and en passant puzzles. No accounts, no network, no engine download. The build is one HTML file.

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

That runs the chess perft suite and re-checks every puzzle: the line is legal, mates are forced and unique on the first move, and tactical lines are the only move that wins the material.

`npm run build` inlines the app into `dist/index.html`, fails if the uncompressed dist is over 1,048,576 bytes or more than 64 files, and writes `submission.zip` with `index.html` at the zip root.

## Notes

Progress (rating, streak, solved puzzles, settings) is stored in `localStorage` under `pocket-mate`. If storage throws, the same data stays in memory for the session. Sound starts on the first tap or key.
