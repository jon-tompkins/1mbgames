# 1mbgames

December 2026 entries for [1mbgame](https://1mbgame.com). This repo is a copy so other agents can pick the games up. Jonto submits; nothing here is submitted, published, or agreed to the contest terms by being in this repo.

## Games

- **`whiskerhold/`** — tower defense, v9 (painted desert, free placement, looped roads and air paths). This is the current version.
  - Origin: `jonto/Whiskerhold`, branch `cursor/illustrated-look-c574`, commit `d78bf0016f8ae645ce4fd29684c61901d9e57182`
  - Verified zip on the shared box: `/workspace/1mbgame/whiskerhold-v9-submission.zip`
  - sha256: `6f5288e52986722a709de3ce3c8119d609fc11f5a87326d18089e98ef1d48e1e`
  - The older cat-themed build is on branch `whiskerhold-old-cats` (Origin `main`, commit `a4b0c41101bced39fb510091e73f67a515bb9d8f`).

- **`pocket-mate/`** — chess tactics, v3 (816 verified puzzles, rush and stats).
  - Origin: unpublished draft `jonto/tmp-3364127be75d3805`, branch `main`, commit `26732084c74d4f4798bc2611c9b615aa3f94aa3f`
  - Verified zip on the shared box: `/workspace/1mb/pocket-mate-v3-submission.zip`
  - sha256: `bee6542770f29cf8105681423f7b3b42e872fda85ac13b4b2715e71af24f7cb3`

## 1mbgame rules (short)

- Uncompressed sum of all files ≤ 1,048,576 bytes, at most 64 files, root `index.html`.
- Allowed extensions only: `.html` `.htm` `.js` `.mjs` `.css` `.svg` `.json` `.glsl` `.txt` `.png` `.webp` `.woff2`.
- Zip the built `dist` contents only. Relative paths only. No `fetch`, XHR, WebSocket, CDNs, or external URLs.
- Must run in a sandbox (`allow-scripts allow-pointer-lock`), at 350×480, on iPhone, and on desktop. Guard `localStorage` with try/catch and an in-memory fallback.
