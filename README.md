# AURELIA VALE — an open-world adventure

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

The Sunspire has gone dark and its twelve sun-crystals lie scattered across
an island vale — from the lighthouse shore to the wolf-haunted pinewood.
You are **Wren of the Vale**: cross the whole island on foot or by hover-cart,
help the villagers of Bramblewick, brave three wolf packs, gather every
crystal, and relight the spire.

## Play it

No build step, no network: open `game/index.html` in a desktop browser
(or serve `game/` with any static server; `node serve.ts` does). Three.js is vendored in
`game/vendor/three/` and wired through an import map.

For development (Node 22+): `npm install`, then `npm run dev`
(Vite), `npm run build`, `npm run preview`. The shipped `game/game.js` is the
esbuild bundle of `src/main.ts` with `three` left external. Root `main.ts`
hands the entry in for make.fun (copies `game/` + `screenshots/`, writes
dossier.json via `vendor/makefun-game.ts`).

## The world

- **Bramblewick village** — 14 cottages, market stalls, a well, lamps that
  light at dusk, chickens, and six villagers with stories to tell
- **Landmarks** — striped lighthouse with a rotating beam, turning windmill,
  castle ruins, a boat harbor, and the crystal Sunspire on its snowy hill
- **Wilds** — pinewood and oak groves (330+ instanced trees), rocks, flowers,
  sheep, drifting pollen, clouds, and a full day/night cycle
- **Quests** — a six-step chain with a golden beacon, distance readout,
  gold/XP/level rewards, and a win state when the spire blazes again
- **Combat** — 10 wolves in three packs that hunt, bite, and can be driven off
- **Hover-cart** — a rideable crystal-powered vehicle for crossing the island
- **HUD** — health/stamina/XP bars, quest panel, compass, live minimap with
  roads, landmarks, crystals and your route; progress auto-saves locally

## Controls

| Key | Action |
|---|---|
| W A S D / arrows | Move |
| Mouse drag | Look around |
| Shift | Sprint (stamina) |
| Space | Jump / cart brake |
| E | Talk · collect crystal · ride cart · relight spire |
| F or click | Sword swing |
| M | Map note · P pause · R restart |

See `dossier/` for design, full controls and build notes, and
`screenshots/` for the vale in pictures. MIT licensed.
