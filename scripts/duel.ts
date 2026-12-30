import { STYLE, chooseAction } from '../src/game/ai'
import { apply, newGame, vp, type Level } from '../src/game/engine'
const [a, b, N, G] = [process.argv[2] as Level, process.argv[3] as Level, +process.argv[4], +process.argv[5]]
if (process.argv[6]) Object.assign(STYLE[a], JSON.parse(process.argv[6]))
let w = 0, va = 0, vb = 0, ms = 0, calls = 0, mx = 0, turns = 0
for (let g = 0; g < G; g++) { // one `a` at a rotating seat against N-1 `b`
  const seat = g % N; let s = newGame(Array.from({ length: N }, (_, i) => ({ name: '', color: i, ai: i === seat ? a : b })), g * 131 + 7)
  while (s.phase !== 'over') { const t = performance.now(), x = chooseAction(s), d = performance.now() - t; ms += d; mx = Math.max(mx, d); calls++; s = apply(s, x).state }
  if (s.winners.includes(seat)) w += 1 / s.winners.length; va += vp(s.players[seat]); vb += s.players.reduce((n, p, i) => n + (i === seat ? 0 : vp(p)), 0) / (N - 1); turns += s.players[0].turns
}
console.log(`${process.argv[6] ?? ''} ${a} vs ${b} x${N}: win ${(w / G * 100).toFixed(0)}% (even ${(100 / N).toFixed(0)}%) vp ${(va / G).toFixed(1)} / ${(vb / G).toFixed(1)}; ${(ms / calls).toFixed(1)}ms avg, ${mx.toFixed(0)}ms max; ${(turns / G).toFixed(1)} turns`)
