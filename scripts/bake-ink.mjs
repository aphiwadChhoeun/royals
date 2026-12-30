// Brush kit: every UI shape is painted here once, then used as a CSS mask or background.
import { saveRGBA, clamp, mix, smooth, fbm, noise, rng } from './lib.mjs'
const O = 'public/ink/', jobs = []
const mask = (name, w, h, f) => jobs.push(saveRGBA(`${O}${name}.webp`, w, h, (x, y) => [0, 0, 0, clamp(f(x, y, x / w, y / h))], { quality: 60, alphaQuality: 88 }))

// horizontal brush strokes: loaded at the left, dry bristles at the right
for (let k = 1; k <= 4; k++) mask(`stroke${k}`, 640, 128, (x, y, u, v) => {
  const s = k * 41.3, mid = .5 + (fbm(u * 2.2, s, 3) - .5) * .12, half = .40 * smooth(-.01, .045, u) * (1 - .28 * smooth(.8, 1, u)) * (.9 + .2 * noise(u * 5, s + 9))
  const e = half - Math.abs(v - mid) + (fbm(u * 26, v * 5 + s, 4) - .5) * .09
  const br = fbm(u * 5 + s, v * 46 + s, 4), dry = smooth(.52, 1.0, u + (fbm(u * 4, v * 12 + s, 2) - .5) * .35)
  return smooth(0, .03, e) * smooth(dry * .74 - .16, dry * .74 + .02, br) * smooth(1, .96, u + (br - .5) * .12) * (.86 + .2 * br)
})
// enso rings
for (let k = 1; k <= 3; k++) mask(`enso${k}`, 360, 360, (x, y, u, v) => {
  const s = k * 17.7, dx = u - .5, dy = v - .5, r = Math.hypot(dx, dy); let a = (Math.atan2(dy, dx) / (2 * Math.PI) + 1.27 + k * .31) % 1
  const R = .40 + (noise(a * 3 + s, s) - .5) * .025, wd = mix(.052, .022, a) * (.8 + .5 * noise(a * 8, s))
  const e = wd - Math.abs(r - R) + (fbm(u * 22 + s, v * 22, 3) - .5) * .014
  const br = fbm(a * 14 + s, (r - R) * 170 + s, 3), dry = smooth(.45, 1, a)
  return smooth(0, .010, e) * smooth(dry * .72 - .14, dry * .72 + .05, br) * smooth(0, .015, a) * smooth(1, .985, a)
})
// splats
for (let k = 1; k <= 4; k++) {
  const R = rng(k * 991), dots = [], arms = Array.from({ length: 9 + k * 2 }, () => ({ a: R() * 6.283, l: .10 + R() ** 2 * .2, w: .01 + R() * .022 }))
  for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = .24 + R() ** .8 * .24; dots.push([.5 + Math.cos(a) * d, .5 + Math.sin(a) * d, .003 + R() ** 3 * .022]) }
  mask(`splat${k}`, 300, 300, (x, y, u, v) => {
    const dx = u - .5, dy = v - .5, r = Math.hypot(dx, dy); let e = .2 - r + (fbm(u * 7 + k * 9, v * 7, 4) - .5) * .11
    for (const A of arms) { const c = Math.cos(A.a), s = Math.sin(A.a), t = dx * c + dy * s, n = Math.abs(-dx * s + dy * c); if (t > 0) { const q = t / (.17 + A.l); if (q < 1) e = Math.max(e, A.w * (1 - q * .8) - n); e = Math.max(e, A.w * .62 - Math.hypot(t - .17 - A.l, n)) } }
    for (const [a, b, s] of dots) e = Math.max(e, s - Math.hypot(u - a, v - b))
    return smooth(0, .008, e) * (.82 + .25 * fbm(u * 9, v * 9, 3))
  })
}
// soft wash pools with darker rims
for (let k = 1; k <= 3; k++) mask(`wash${k}`, 420, 420, (x, y, u, v) => {
  const s = k * 23, r = Math.hypot(u - .5, v - .5), e = .40 - r + (fbm(u * 4 + s, v * 4, 5) - .5) * .28
  return smooth(0, .03, e) * (.34 + .5 * Math.exp(-e * 22) + .3 * (fbm(u * 5 + s, v * 5 + s, 5) - .4))
})
// round playing piece
mask('token', 160, 160, (x, y, u, v) => { const r = Math.hypot(u - .5, v - .5), e = .44 - r + (fbm(u * 6, v * 6, 4) - .5) * .06; return smooth(0, .02, e) * (.9 + .15 * fbm(u * 12, v * 12, 3)) })
// victory seals, worn like a cinnabar chop
const worn = (e, u, v, s) => smooth(0, .02, e + (fbm(u * 14 + s, v * 14, 3) - .5) * .035) * smooth(.2, .33, fbm(u * 24 + s, v * 24, 3) + (e > .1 ? .06 : 0)) * (.9 + .15 * noise(u * 40, v * 40)) * (1 - .85 * smooth(.012, 0, Math.abs(e - .055)))
mask('seal-hex', 160, 176, (x, y, u, v) => { const X = Math.abs(u - .5), Y = Math.abs(v - .5); return worn(Math.min(.46 - X, .48 - (Y + X * .5)), u, v, 1) })
mask('seal-round', 160, 160, (x, y, u, v) => worn(.47 - Math.hypot(u - .5, v - .5), u, v, 2))
mask('seal-square', 160, 160, (x, y, u, v) => worn(.46 - Math.max(Math.abs(u - .5), Math.abs(v - .5)), u, v, 3))
mask('seal-shield', 160, 180, (x, y, u, v) => { const hw = v < .5 ? .45 : .45 * Math.sqrt(clamp(1 - ((v - .5) / .47) ** 2)); return worn(Math.min(hw - Math.abs(u - .5), v - .04, .97 - v), u, v, 4) })
// skylines: silhouettes dark at the roofline, dissolving toward the ground
for (let k = 1; k <= 5; k++) {
  const R = rng(k * 77 + 5), cap = k >= 4, B = []
  for (let i = 0; i < 15; i++) { const cx = .06 + i / 14 * .88, tall = 1 - Math.abs(cx - .5) * 1.0; const t = R(); B.push({ x: cx, w: .028 + R() * .035, h: (.22 + R() * .3) * tall + (t > .72 ? .16 : 0) + (cap ? .06 : 0), t: t > .72 ? 'spire' : t > .55 ? 'dome' : cap && t > .3 ? 'cren' : 'roof', s: .05 + R() * .06 }) }
  for (const x of cap ? [.2, .36, .66, .82] : [.24, .78]) B.push({ x, w: .03 + R() * .015, h: .46 + R() * .16, t: cap && R() > .5 ? 'cren' : 'spire', s: .1 })
  mask(`city${k}`, 480, 240, (x, y, u, v) => {
    const X = u + (fbm(u * 20, v * 20, 2) - .5) * .008, Y = (1 - v) + (fbm(u * 20 + 9, v * 20, 2) - .5) * .02; let a = 0, line = 0
    for (const b of B) {
      const d = Math.abs(X - b.x); let top = b.h
      if (b.t === 'spire') top = b.h + (d < b.w ? (1 - d / b.w) ** 1.3 * .32 : 0); else if (b.t === 'dome') top = b.h + Math.sqrt(Math.max(0, 1 - (d / b.w) ** 2)) * .12 + (d < .003 ? .08 : 0)
      else if (b.t === 'cren') top = b.h + (((X - b.x + 1) * 90 % 2) < 1 ? .035 : 0); else top = b.h + Math.max(0, 1 - d / b.w) * b.s
      if (d < b.w && Y < top) { const depth = top - Y; a = Math.max(a, (.50 - depth * .95) + .4 * Math.exp(-depth * 34) + (X > b.x ? .12 : 0)); if (b.w - d < .0045) line = Math.max(line, .5 - depth * .7) }
    }
    const g = fbm(u * 9 + k, v * 9, 4)
    return clamp(Math.max(a, line)) * (.62 + .6 * g) * smooth(0, .34, Y + (g - .5) * .25)
  })
}
// paper stocks
const paper = (name, w, h, inset, rough, base, dark = 0) => jobs.push(saveRGBA(`${O}${name}.webp`, w, h, (x, y) => {
  const n = (fbm(x / 9, y / 9, 4) - .5) * rough, d = Math.min(x, y, w - 1 - x, h - 1 - y) - inset + n, a = smooth(-.8, 1.2, d)
  const f = fbm(x / 90, y / 90, 5), g = noise(x * .9, y * .9), fib = noise(x / 26 + fbm(x / 40, y / 40, 2) * 6, y / 1.6), ed = Math.exp(-Math.max(0, d) / 9) * .13 + Math.exp(-Math.max(0, d) / 46) * .07
  const m = 1 + (f - .5) * .14 + (g - .5) * .035 + (fib - .5) * .03 - (dark ? -ed * .5 : ed)
  return [base[0] * m, base[1] * m * (1 - ed * .12), base[2] * m * (1 - ed * .35), a]
}, { quality: 82, alphaQuality: 90 }))
paper('card', 280, 392, 5, 7, [.955, .925, .855])
paper('card-dark', 280, 392, 5, 7, [.13, .125, .14], 1)
paper('panel', 1100, 800, 12, 20, [.945, .91, .835])
paper('strip', 640, 260, 6, 11, [.945, .91, .835])
await Promise.all(jobs)
