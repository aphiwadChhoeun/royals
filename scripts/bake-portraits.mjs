// Repaints the board's own portraits and coats of arms as ink + light colour wash.
import sharp from "sharp"
import fs from "node:fs"
import { loadRGB, saveRGBA, blur, clamp, mix, smooth, fbm, noise } from './lib.mjs'
const K = 2757 / 1932, SRC = 'source/board.png', Z = 4
const crop = (cx, cy, w, h) => loadRGB(SRC, { left: Math.round((cx - w / 2) * K), top: Math.round((cy - h / 2) * K), width: Math.round(w * K), height: Math.round(h * K) }, Z)
const lumOf = im => Float32Array.from(im.ch[0], (r, i) => .3 * r + .59 * im.ch[1][i] + .11 * im.ch[2][i])

// face centres (board coords at 1932px); `up` = upper medallion, `lo` = lower medallion of another city
const P = {
  king:     { up: [453, 1500], bg: [.55, .36, .18] },
  princess: { up: [577, 110], lo: [922, 803] },
  cardinal: { up: [764, 1372], lo: [663, 628] },
  duke:     { up: [367, 313], lo: [574, 243] },
  countess: { up: [492, 1204], lo: [368, 452] },
  baron:    { up: [1541, 275], lo: [488, 1348] },
  marshal:  { lo: [1540, 430] },
}
P.king.up = [378, 1482]
const OCC = {
  king: [[-9, 158, 58, 420], [204, 162, 320, 420], [-9, 298, 320, 420]],
  princess: [[-9, 170, 56, 216], [208, 162, 320, 212]],
  cardinal: [[-9, 182, 72, 218], [226, 180, 320, 220]],
  duke: [[-9, 174, 62, 216], [216, 172, 320, 214]],
  countess: [[-9, 174, 64, 216], [204, 174, 320, 214]],
  baron: [[-9, 184, 68, 228], [186, 188, 320, 232]],
  marshal: [[-9, -9, 320, 46], [-9, 60, 54, 204], [198, 58, 320, 210]],
}
// oval inside the gilt frame: cx, cy, rx, ry in the same frame
const OV = { king: [148, 172, 112, 158], princess: [147, 166, 110, 146], cardinal: [160, 172, 114, 146], duke: [152, 172, 116, 148], countess: [140, 166, 114, 144], baron: [150, 196, 116, 148], marshal: [140, 176, 118, 146] }
const W = 116, H = 150, DY = 24 // crop window; face sits above centre
async function portrait(name, p) {
  const main = p.up ?? p.lo
  let im = await crop(main[0], main[1] + DY, W, H)
  const { w, h } = im
  if (p.up && p.lo) { // align + graft shoulders from the lower medallion
    const lo = await crop(p.lo[0], p.lo[1] + DY, W + 24, H + 24), A = blur(lumOf(im), w, h, 3), B = blur(lumOf(lo), lo.w, lo.h, 3)
    const off = Math.round(12 * K * Z); let best = -2, bx = 0, by = 0
    const x0 = w * .36 | 0, x1 = w * .64 | 0, y0 = h * .2 | 0, y1 = h * .46 | 0
    const score = (dx, dy, st) => { let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0; for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const a = A[y * w + x], b = B[(y + off + dy) * lo.w + x + off + dx]; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; n++ } return (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n)) }
    for (let dy = -off; dy < off; dy += 4) for (let dx = -off; dx < off; dx += 4) { const s = score(dx, dy, 6); if (s > best) { best = s; bx = dx; by = dy } }
    const cx = bx, cy = by; for (let dy = cy - 4; dy <= cy + 4; dy++) for (let dx = cx - 4; dx <= cx + 4; dx++) { if (Math.abs(dy) > off || Math.abs(dx) > off) continue; const s = score(dx, dy, 3); if (s > best) { best = s; bx = dx; by = dy } }
    console.log(name, 'align', best.toFixed(3), bx, by)
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { const edge = Math.abs(x / w - .5); const t = smooth(.5, .6, y / h + (edge > .2 ? .06 : 0)); if (!t) continue; const yy = y + off + by, xx = x + off + bx; if (yy >= lo.h || xx >= lo.w || yy < 0 || xx < 0) continue; const j = yy * lo.w + xx, i = y * w + x; for (let c = 0; c < 3; c++) im.ch[c][i] = mix(im.ch[c][i], lo.ch[c][j], t) } }
  }
  // paint out the gilt frame and what is left of the number cards: pull colour in from known pixels, coarse to fine
  const F = w / 310, q = OV[name], known = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / F, v = y / F; let k = 1 - smooth(.95, .99, Math.hypot((u - q[0]) / q[2], (v - q[1]) / q[3]))
    for (const [x0, y0, x1, y1] of OCC[name]) k = Math.min(k, 1 - smooth(-3, 0, Math.min(u - x0, x1 - u, v - y0, y1 - v)))
    known[y * w + x] = k
  }
  const lv = [3, 8, 20, 50].map(sg => ({ m: blur(known, w, h, sg), c: im.ch.map(c => blur(c.map((v, i) => v * known[i]), w, h, sg)) }))
  for (let c = 0; c < 3; c++) for (let i = 0; i < w * h; i++) {
    if (known[i] > .999) continue
    let f = .5; for (let l = 3; l >= 0; l--) { const m = lv[l].m[i]; if (m > 1e-4) f = mix(f, lv[l].c[c][i] / m, smooth(.02, .3, m)) }
    im.ch[c][i] = mix(f, im.ch[c][i], known[i])
  }
  await ink(`public/ink/${name}.webp`, im, p, name)
}
async function ink(file, im, p, name) {
  const tmp = file.replace('.webp', '.tmp.png'), box = OV[name]
  const { w, h } = im, ch = im.ch.map(c => blur(c, w, h, 2.6)), L = lumOf({ ch })
  // local contrast normalisation -> strong ink modelling even for a flat source
  const mean = blur(L, w, h, 46), sq = blur(L.map((v, i) => (v - mean[i]) ** 2), w, h, 46)
  const N = L.map((v, i) => clamp(.5 + (v - mean[i]) / (Math.sqrt(sq[i]) * 4 + .05) * .75 + (mean[i] - .42) * .75))
  const g1 = blur(L, w, h, 1.6), g2 = blur(L, w, h, 3.6), g3 = blur(L, w, h, 7)
  const tone = blur(N, w, h, 2.2)
  if (process.env.DEBUG) await saveRGBA(`${process.env.DEBUG}/${name}_src.png`, w, h, (x, y, i) => [im.ch[0][i], im.ch[1][i], im.ch[2][i], 1])
  const srt = Float32Array.from(L).sort(), lo = srt[srt.length * .02 | 0], hi = srt[srt.length * .97 | 0]
  await saveRGBA(tmp, w, h, (x, y, i) => {
    const jx = fbm(x / 34, y / 34, 4) - .5, jf = fbm(x / 7, y / 7, 3) - .5
    const line = smooth(.016, .062, (g2[i] - g1[i]) * 1.5 + (g3[i] - g2[i]) * .9 + jf * .004) * (.78 + .4 * fbm(x / 26, y / 26, 3))
    const t = 1 - (tone[i] * .55 + clamp((L[i] - lo) / (hi - lo)) * .45) + jx * .1 + jf * .03
    // three stacked washes with pooled (darker) edges
    let d = 0; for (const [th, a] of [[.30, .10], [.42, .16], [.54, .26], [.66, .42], [.78, .62]]) { const s = smooth(th - .05, th + .05, t); d += a * s * (1 + .35 * (1 - Math.abs(2 * smooth(th - .03, th + .07, t) - 1)) * (s > .2 ? 1 : 0)) }
    d *= .86 + .3 * fbm(x / 5, y / 5, 2)
    let ink = clamp(1 - (1 - clamp(d)) * (1 - clamp(line) * .92))
    const r = ch[0][i], g = ch[1][i], b = ch[2][i], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / (mx + .08)
    const pig = smooth(.1, .5, sat) * .78 * (1 - ink * .5) * (.72 + .5 * fbm(x / 18, y / 18, 3))
    const nr = r / (mx + .01), ng = g / (mx + .01), nb = b / (mx + .01), av = (nr + ng + nb) / 3, v = q => clamp(av + (q - av) * 1.35) * .74, col = [v(nr), v(ng), v(nb)]
    const a = clamp(1 - (1 - ink) * (1 - pig))
    // brushed vignette
    const q = OV[name], fr = w / 310, ex = (x / fr - q[0]) / q[2], ey = (y / fr - q[1]) / q[3], rr = Math.sqrt(ex * ex + ey * ey) + (fbm(x / 20, y / 20, 4) - .5) * .2
    const m = 1 - smooth(.9, .97, rr)
    const kk = ink / (a + 1e-4)
    return [mix(col[0], .07, kk), mix(col[1], .06, kk), mix(col[2], .075, kk), a * m]
  })
  const F = w / 310 // trim to the oval so every portrait shares one frame
  await sharp(tmp).extend({ left: 60, right: 60, top: 60, bottom: 60, background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer().then(b => sharp(b).extract({ left: Math.round((box[0] - 122) * F) + 60, top: Math.round((box[1] - 158) * F) + 60, width: Math.round(244 * F), height: Math.round(316 * F) }).webp({ quality: 90, alphaQuality: 95 }).toFile(file))
  fs.unlinkSync(tmp)
}
// coats of arms -> single-colour brush masks (alpha only), tinted by CSS
const C = { britain: [726, 377, 'light'], france: [812, 972, 'light'], german: [1608, 558, 'dark'], spain: [350, 1760, 'edge'] }
async function crest(name, [cx, cy, mode]) {
  const im = await loadRGB(SRC, { left: Math.round((cx - 52) * K), top: Math.round((cy - 58) * K), width: Math.round(104 * K), height: Math.round(116 * K) }, 3)
  const { w, h } = im, L = blur(lumOf(im), w, h, 2.2), M = blur(L, w, h, 20), G = blur(im.ch[1], w, h, 2.2), GM = blur(G, w, h, 22)
  if (process.env.DEBUG) await saveRGBA(`${process.env.DEBUG}/${name}_src.png`, w, h, (x, y, i) => [im.ch[0][i], im.ch[1][i], im.ch[2][i], 1])
  await saveRGBA(`public/ink/crest-${name}.webp`, w, h, (x, y, i) => {
    const j = (fbm(x / 6, y / 6, 3) - .5) * .06
    const v = mode === 'light' ? G[i] - GM[i] - .03 : mode === 'dark' ? .46 - L[i] : GM[i] - G[i] - .01
    const u = x / w - .5, t = y / h, half = t < .55 ? .37 : .37 * Math.sqrt(clamp(1 - ((t - .55) / .36) ** 2))
    const inside = smooth(0, .02, Math.min(half - Math.abs(u), t - .115))
    return [0, 0, 0, smooth(0, .05, v + j) * inside * (.8 + .35 * fbm(x / 14, y / 14, 3))]
  })
}
const only = process.argv[2]
if (only) await (P[only] ? portrait(only, P[only]) : crest(only, C[only]))
else { // one process per picture
  const { spawn } = await import('node:child_process')
  await Promise.all([...Object.keys(P), ...Object.keys(C)].map(n => new Promise((ok, no) => spawn(process.execPath, [process.argv[1], n], { stdio: 'inherit' }).on('exit', c => c ? no(Error(n)) : ok()))))
}
