# Royals, in ink

A digital version of the board game *Royals* for 2 to 5 noble houses, painted in ink wash. React, TypeScript and Vite, with no game or animation libraries.

```
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm test` | Rules tests, plus complete AI games at every player count |
| `npm run build` | Type-check and build to `dist/` |
| `npm run bake` | Repaint every image in `public/ink` from `source/board.png` and Natural Earth coastlines |
| `npm run duel -- sovereign courtier 3 200` | Pit one AI level against another over 200 three-player games |

## Layout

- `src/game`: the rules (`engine.ts`), the board transcribed from the source image (`data.ts`) and the AI (`ai.ts`). Pure, with no UI code.
- `src/gfx`: the WebGL paper (`ink.ts`) and the brush effects drawn over it (`fx.ts`).
- `src/ui`: the table, the controller (`store.ts`) and the event-to-motion director (`juice.ts`).
- `scripts`: the offline painters. `npm run bake` needs your own `source/board.png`, which is not in the repository. The painted results are, so the game runs without it.

## Rulings

- Where the rulebook's pictures and the supplied board differ, the board wins.
- Wild cards only cover what you lack: cards of the right country are always spent first.
- With two players any two colours may be chosen. Each still gets the 46 cubes the rules give black and white.
- The rulebook has the youngest player start. Here the starting seat is random.

The portraits and coats of arms are derived from the publisher's board art, so keep this to personal use unless you have their permission. The coastlines are public domain.
