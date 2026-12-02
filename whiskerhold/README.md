# Whiskerhold

A tower defense game. The rats of Whiskerhold hold the dirt road. The Cat Legion wants the cheese, the couches, and breakfast. Everything in this project is original: canvas art, story, and WebAudio sound. No accounts, no server, no paid assets.

## Play

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:8734](http://127.0.0.1:8734).

On a phone, play in landscape. Portrait shows a turn-sideways prompt. The meadow fills the space between a narrow tower rail and the ability buttons, with the counters overlaid on the grass, including when the Safari toolbar is showing. Add it to the home screen for a fullscreen icon; Android can also use the fullscreen button.

Or build one file and open it:

```bash
npm run build
```

`dist/index.html` is self-contained (script, style, and font are inlined). Serve that folder, or open the file directly in a browser.

Progress, stars, and mute are stored in `localStorage` under `whiskerhold-v1`.

## How to play

- **Defend the cheese door.** Cats walk the road. Each one that arrives costs lives. At zero lives, the hold falls.
- **Build on the stone pads.** Pick a tower along the bottom, then a pad. The ring is its reach. Cannons, mortars, mint, and glue cannot see sky-cats. Whiskerguns and the Longtail Rifle can.
- **Upgrade or sell.** Each tower has two upgrades. Sell returns 60% of what you spent.
- **Call the wave.** The first march waits for you. After that, send the next wave early for extra crumbs, or let the timer start it. You can also send the next march while cats are still on the road, for a bigger bonus and a bigger mess.
- **Abilities**, on the right: Cheese Bomb (splash, sky included), Glue Pot (drop it on the road), War Drum (every tower fires faster for a few seconds).
- **Stars.** Clearing a hold is one star. Keeping 40% of your lives is two. Keeping 75% is three. The next hold unlocks when you win.

Keys: `1`–`7` pick a tower, `U` upgrades the selected tower, `Enter` calls the wave, `Space` pauses, `F` toggles 1×/2×, `M` mutes, `Esc` cancels or skips a scene.

## Towers

| Tower | Role |
| --- | --- |
| Crumb Cannon | Cheap shots at the road. Cannot see flyers. |
| Whiskergun | Fast little shots. Road and sky. Good on swarms. |
| Cheddar Mortar | Slow splash on the road. Blind to the sky. |
| Mint Chiller | Slows a clump on the road. Flyers ignore it. |
| Longtail Rifle | Long reach, punches armor, plucks sky-cats. |
| Cheese Press | Pays crumbs on a timer. Never shoots. |
| Nib's Banner | Towers inside the ring hit harder and faster. |

## Attackers

Kitten Scouts, Alley Runners (fast), Iron Toms (armor), Pouncelets (swarms), Sky Moggies (flying), Field Nurses (heal the cats beside them), and Buckler Cats (a bubble that soaks hits). Each hold ends with its own boss: Bruiser Brutus, Captain Zoom, Dame Ironwhisker, Colonel Mittens, and General Purrcival.

## Holds

1. **Meadow Gate** — 8 waves. A short bend and the first banners.
2. **Barley Bend** — 10 waves. A longer snake, then cats who can fly.
3. **Cinder Creek** — 12 waves. One bridge, nurses in the column, a dame in plate.
4. **Yarnworks Yard** — 13 waves. Shields, and a colonel who keeps making more cats.
5. **Moonlit Siege** — 15 waves. Every trick they have, and the general who thought of them.

`npm test` plays every hold headlessly with a scripted defender (and a cannon-only defender, who should win the meadow and lose the later holds).

## Deploy on Vercel

The repo is a static Vite site. `vercel.json` sets the framework, build, and output:

- Build command: `npm run build`
- Output directory: `dist`
- `npm run build` fails if `dist/` is over 1,000,000 bytes raw, and prints the raw and gzip totals.

Import the project in Vercel and deploy. No environment variables are required. The production file is a single `index.html`, so a static host that serves that file is enough.

## Develop

```bash
npm run dev      # game at port 8734
npm test         # headless balance playtest
npm run build    # dist/index.html
npm run preview  # serve the build on port 8735
```

`?bot=1` spectates the scripted defender. `?level=meadow` (or `barley`, `creek`, `yarn`, `siege`, `kite`) jumps into a hold. `?mute=1` starts quiet. `?skip=1` skips story scenes.
