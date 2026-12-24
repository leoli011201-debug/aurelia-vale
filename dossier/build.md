# Build & run

## Play (no build)
Open `index.html` in a desktop browser, or serve this folder statically
(e.g. `npx serve .`). The game makes no network requests and loads no
external assets: Three.js is vendored at `vendor/three/three.module.min.js`
(+ `three.core.min.js`) and resolved through the import map in `index.html`;
`game.js` is the prebuilt bundle of the TypeScript source.

## Develop
Requires Node.js 22 or newer.

```bash
npm install        # three, @types/three, typescript, vite (devDependencies only)
npm run dev        # Vite dev server
npm run build      # Vite production build into dist/
npm run preview    # preview the production build
```

## Source layout
- `src/main.ts` — the entire game (single entry, ~1,070 lines, typed,
  no JSX, no CSS/asset imports, no Vite-specific syntax; bundles cleanly
  with esbuild: `esbuild src/main.ts --bundle --format=esm --external:three`)
- `index.html` — HUD DOM, styles, import map
- `game.js` — shipped esbuild bundle of `src/main.ts`
- `vendor/three/` — unmodified Three.js build files
- `screenshots/` — 1280x720 captures (`?shot=title|village|cart|pinewood|castle|lighthouse|spire|harbor` stages the camera)
- `dossier/` — design, controls, build notes
- `session/` — build-session record (see its README)

No other dependencies. No React/Vue/Phaser/etc., no CSS framework, no
eval, no tracking, no ads. WebGL failure shows a friendly message;
window resize is handled; pause (P) and restart (R) are built in.
