# Opening Trainer

A chess opening trainer for the iPhone Home Screen. 56 lines (35 variations, 21 traps) in the Ponziani, Jobava London, Modern Scandinavian and French Defense. Every move is graded with Stockfish. After the first launch it works offline.

## Install on iPhone

1. Open [samuel-philipp.github.io/Chess-opening-trainer](https://samuel-philipp.github.io/Chess-opening-trainer/) in Safari.
2. Tap Share, then **Add to Home Screen**. If you see **Open as Web App**, keep it on.
3. Open the new icon once while online. Progress > On this device says when it is ready offline.

Progress stays on the phone. Use Progress > Save backup before deleting the app.

## Develop

The site is the plain `docs/` folder. GitHub Pages serves a copy of it from the `gh-pages` branch, which `npm run deploy` updates.

- `npm start` serves it locally.
- `npm run build` stamps `docs/sw.js` with a new version. Run it after every change, or installed apps won't update.
- `npm test` plays every lesson and checks games, backup and offline use (`npx playwright install chromium` first). `node tools/test.js lessons` or `ui` runs one half.
- Openings live in `docs/openings.js`, their precomputed evaluations in `docs/evals.js`. New positions need new evaluations.

## Licenses

Code: GPL-3.0. Engine: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 17.1, GPL-3.0. [Pieces](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard): Cburnett and Rfc1394, CC BY-SA 3.0. Font: Geist, SIL OFL 1.1. Move rules: [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause.
