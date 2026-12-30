// Paints Europe in ink wash. Coastlines: Natural Earth (public domain) via world-atlas.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import os from 'node:os'
import fs from 'node:fs'
import sharp from 'sharp'
import { clamp, mix, smooth, fbm, noise, rng, blur, edt } from './lib.mjs'
const S = +(process.env.SCALE ?? 1.25), X0 = -420, Y0 = -190, SW = 2760, SH = 1460, W = Math.round(SW * S), H = Math.round(SH * S)
const px = lon => (905 + (lon - 4.25) * 37 - X0) * S, py = lat => (16 + (57.4 - lat) * 40.5 - Y0) * S
const G = { britain: [826, 372], france: [250], spain: [724], german: [276, 40, 203, 705, 442] }
const PIG = { britain: [.70, .20, .14], france: [.16, .32, .56], spain: [.80, .55, .13], german: [.22, .43, .27] }

if (isMainThread) {
  const { feature } = await import('topojson-client')
  const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-10m.json')), F = feature(topo, topo.objects.countries).features
  const path = (fs, clip) => fs.flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).filter(p => p[0].some(([a, b]) => a > -34 && a < 48 && b > 22 && b < 68))
    .map(p => p.map(r => 'M' + r.map(([a, b]) => `${px(clip ? Math.min(a, clip(b)) : a).toFixed(1)},${py(b).toFixed(1)}`).join('L') + 'Z').join('')).join('')
  const ras = async d => { const { data, info } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path fill="#fff" fill-rule="evenodd" d="${d}"/></svg>`), { unlimited: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = data[i * info.channels + 3] / 255; return o }
  const by = ids => F.filter(f => ids.includes(+f.id))
  const names = Object.keys(G), [land, pol, ...reg] = await Promise.all([ras(path(F)), ras(path(by([616]), b => 17.2 + (b - 51) * -.12 + Math.sin(b * 5.1) * .42 + Math.sin(b * 13.7) * .2)), ...names.map(n => ras(path(by(G[n]))))])
  for (let i = 0; i < pol.length; i++) reg[3][i] = Math.max(reg[3][i], pol[i])
  { const s = blur(reg[3], W, H, 1.4 * S); for (let i = 0; i < s.length; i++) reg[3][i] = Math.min(land[i], smooth(.3, .6, s[i])) }
  const sdf = m => { const a = edt(i => m[i] > .5, W, H), b = edt(i => m[i] <= .5, W, H); const o = new Float32Array(new SharedArrayBuffer(W * H * 4)); for (let i = 0; i < o.length; i++) o[i] = (a[i] - b[i]) / S; return o } // + outside, - inside
  const sd = [land, ...reg].map(sdf)
  // sumi mountains, painted back to front
  const mt = new Float32Array(new SharedArrayBuffer(W * H * 4)), er = new Float32Array(new SharedArrayBuffer(W * H * 4)), R = rng(12)
  const ranges = [[[6.2, 44.4], [7, 45.8], [9, 46.5], [11.5, 47], [14, 47.2]], [[6.4, 44], [7.2, 45.2], [10, 46.1], [12.6, 46.5]], [[-1.6, 43], [.6, 42.65], [2.7, 42.4]], [[-6, 43.05], [-3.8, 43]], [[2.4, 45.6], [3.2, 44.6]], [[-5, 57.4], [-4, 56.8]], [[-3.6, 37.1], [-2.6, 37.4]], [[9, 44.4], [11, 43.9], [13.2, 42.6], [15, 41], [16.2, 39.6]], [[18.4, 49.2], [21, 49.2], [24, 48.2], [25.6, 46.2], [24, 45.4]], [[15.2, 45], [17.4, 43.9], [19.6, 42.6], [21, 40.8], [22, 39]], [[6.5, 60.5], [8, 61.8]], [[-8, 31], [-4, 33.6], [0, 35], [5, 35.6], [9, 35.8]], [[23, 42.6], [26, 42.7]], [[8, 48], [8.3, 48.6]], [[13, 50.5], [15.5, 50.8]]]
  const peaks = []; for (const r of ranges) for (let i = 0; i < r.length - 1; i++) { const n = Math.hypot((r[i + 1][0] - r[i][0]) * 37, (r[i + 1][1] - r[i][1]) * 40) / 21; for (let j = 0; j < n; j++) { const t = (j + R() * .6) / n; peaks.push([px(mix(r[i][0], r[i + 1][0], t)) + (R() - .5) * 14 * S, py(mix(r[i][1], r[i + 1][1], t)) + (R() - .5) * 13 * S, (17 + R() * 19) * S, R() * 99]) } }
  peaks.sort((a, b) => a[1] - b[1])
  for (const [cx, by_, h, s] of peaks) { const w = h * 1.05; for (let y = Math.max(0, by_ - h * 1.2 | 0); y < Math.min(H, by_ + h * .1); y++) for (let x = Math.max(0, cx - w | 0); x < Math.min(W, cx + w); x++) {
    const u = (x - cx) / w, t = (by_ - y) / h, n = (noise(u * 7 + s, 3) - .5) * .2 + (noise(u * 19 + s, 5) - .5) * .09, ridge = (1 - Math.abs(u) ** .82) * (1 + n), d = ridge - t; if (d < -.04) continue
    const i = y * W + x, body = smooth(-.02, .03, d) * smooth(-.05, .3, t); mt[i] *= 1 - body; er[i] = Math.max(er[i], body)
    const stroke = smooth(.10 * (.5 + noise(u * 9 + s, 1)), .0, Math.abs(d - .02)) * (.55 + .5 * noise(u * 12, s)), side = u > (noise(t * 6 + s, 2) - .5) * .25 ? smooth(.75, 0, d) * .42 * (.5 + fbm(x / 7 / S, y / 16 / S, 3)) : 0
    mt[i] = Math.max(mt[i], (stroke + side) * smooth(-.02, .3, t)) } }
  // drawn ornaments (vector -> roughened by the painter)
  const rose = (x, y, r) => { let o = `<g transform="translate(${x},${y})" fill="none" stroke="#fff">`; for (const [q, w] of [[1, 2], [.93, .8], [.6, 1.2], [.56, .6]]) o += `<circle r="${r * q}" stroke-width="${w}"/>`; for (let i = 0; i < 16; i++) { const a = i * 22.5, l = i % 4 === 0 ? 1.22 : i % 2 === 0 ? .9 : .56, b = i % 4 === 0 ? .15 : .1; o += `<g transform="rotate(${a})"><path d="M0,${-r * l}L${r * b},${-r * .2}L0,0Z" fill="#fff" stroke-width="1"/><path d="M0,${-r * l}L${-r * b},${-r * .2}L0,0Z" stroke-width="1.2"/></g>` } for (let i = 0; i < 72; i++) o += `<path transform="rotate(${i * 5})" d="M0,${-r * .93}V${-r}" stroke-width=".9"/>`; return o + '</g>' }
  const ship = (x, y, k, f = 1) => `<g transform="translate(${x},${y}) scale(${k * f},${k})" stroke="#fff" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path fill="#fff" d="M-34,2C-30,14 -22,20 -8,20L20,20C30,18 36,8 40,-8L30,-4L28,4L-18,5L-22,-2Z"/><path d="M-14,4V-46M6,4V-58M24,2V-38M-34,2L-56,-12M-56,-12L-14,-46L6,-58L24,-38L40,-8"/><path fill="#fff" fill-opacity=".34" d="M-26,-40Q-14,-34 -2,-40Q3,-28 -1,-14Q-14,-8 -27,-14Q-21,-28 -26,-40ZM-6,-53Q6,-48 18,-53Q25,-36 19,-17Q6,-10 -7,-17Q0,-36 -6,-53ZM16,-34Q24,-31 32,-34Q36,-24 32,-12Q24,-8 16,-12Q20,-24 16,-34Z"/><path d="M6,-58Q14,-64 22,-59M-14,-46Q-7,-51 0,-47" stroke-width="2.4"/><path d="M-62,24Q-50,18 -38,24T-14,24T10,24T34,24T56,23M-44,31Q-34,27 -24,31T-4,31T18,31T38,30" stroke-width="1.3"/></g>`
  const serpent = (x, y, k) => `<g transform="translate(${x},${y}) scale(${k})" stroke="#fff" fill="none" stroke-linecap="round"><path stroke-width="7" d="M-70,6C-66,-30 -40,-34 -34,2"/><path stroke-width="6" d="M-14,4C-12,-22 12,-24 16,4"/><path stroke-width="4.5" d="M34,4C36,-12 50,-14 54,3"/><path stroke-width="3" d="M66,2C70,-10 82,-14 88,-22L80,-24M88,-22L92,-14"/><path fill="#fff" stroke-width="2" d="M-70,4C-74,-12 -84,-24 -98,-22L-112,-14L-98,-12L-108,-6C-96,-2 -86,2 -82,10Z"/><path stroke-width="1.4" d="M-124,10Q-112,5 -100,10T-76,10T-52,10T-28,10T-4,10T20,10T44,10T68,10T92,9M-90,18Q-78,14 -66,18T-42,18T-18,18T6,18T30,18"/></g>`
  const X = x => (x - X0) * S, Y = y => (y - Y0) * S
  const orn = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g transform="scale(${S}) translate(${-X0},${-Y0})">${rose(352, 610, 62)}${ship(318, 332, .82)}${ship(905, 32, .5, -1)}${serpent(330, 90, .62)}${ship(985, 742, .5)}${ship(-160, 560, 1.2)}${serpent(-190, 960, 1.1)}${ship(1560, 960, .7, -1)}</g></svg>`)).ensureAlpha().raw().toBuffer()
  const on = new Float32Array(new SharedArrayBuffer(W * H * 4)); for (let i = 0; i < on.length; i++) on[i] = orn[i * 4 + 3] / 255
  const out = new Uint8Array(new SharedArrayBuffer(W * H * 3)), n = Math.min(12, Math.max(2, os.cpus().length - 2)), bands = n * 3
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { sd, mt, er, on, out, rows: Array.from({ length: H }, (_, y) => y).filter(y => (y * bands / H | 0) % n === k) } }).on('exit', ok).on('error', no))))
  const file = process.env.OUT ?? 'public/ink/map.webp'
  await sharp(Buffer.from(out.buffer), { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90, effort: 5 }).toFile(file)
  if (!process.env.OUT) { // half-page atlas for the shader: top RGB = britain,france,spain; bottom RGB = german,land,coast distance
    const q = 4, w = SW / q | 0, h = SH / q | 0, b = Buffer.alloc(w * h * 2 * 3), at = (m, x, y) => m[Math.min(H - 1, (y + .5) * q * S | 0) * W + Math.min(W - 1, (x + .5) * q * S | 0)], soft = v => clamp(.5 - v / 14) * 255
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, j = i + w * h * 3; b[i] = soft(at(sd[1], x, y)); b[i + 1] = soft(at(sd[2], x, y)); b[i + 2] = soft(at(sd[3], x, y)); b[j] = soft(at(sd[4], x, y)); b[j + 1] = soft(at(sd[0], x, y)); b[j + 2] = clamp(Math.abs(at(sd[0], x, y)) / 128) * 255 }
    await sharp(b, { raw: { width: w, height: h * 2, channels: 3 } }).png({ compressionLevel: 9 }).toFile('public/ink/regions.png')
  }
  console.log('map', W, H, (fs.statSync(file).size / 1024 | 0) + 'kB')
} else {
  const { sd, mt, er, on, out, rows } = workerData, pig = Object.values(PIG), INK = [.085, .08, .095]
  const samp = (m, x, y) => { x = clamp(x, 0, W - 2); y = clamp(y, 0, H - 2); const a = x | 0, b = y | 0, u = x - a, v = y - b, i = b * W + a; return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + W] * (1 - u) + m[i + W + 1] * u) * v }
  for (const y of rows) for (let x = 0; x < W; x++) {
    const X = x / S, Y = y / S, i = y * W + x
    const jx = (fbm(X / 13, Y / 13, 3) - .5) * 5, jy = (fbm(X / 13 + 50, Y / 13, 3) - .5) * 5
    const d = samp(sd[0], x + jx * S, y + jy * S), big = fbm(X / 260, Y / 260, 5), mid = fbm(X / 60 + 7, Y / 60, 5), fine = noise(X * 1.1, Y * 1.1), gran = fbm(X / 5, Y / 5, 3)
    const fib = noise(X / 30 + mid * 5, Y / 1.7), ptone = 1 + (big - .5) * .11 + (mid - .5) * .05 + (fine - .5) * .03 + (fib - .5) * .022
    let c = [.955 * ptone, .922 * ptone, .848 * ptone]
    const lay = (col, a) => { a = clamp(a); for (let k = 0; k < 3; k++) c[k] = mix(c[k], c[k] * col[k] * 1.04, a) } // multiply like pigment
    const cover = (col, a) => { a = clamp(a); for (let k = 0; k < 3; k++) c[k] = mix(c[k], col[k], a) }
    if (d > 0) {
      const sea = [.44, .54, .60]
      lay(sea, .20 + .42 * smooth(.38, .72, big) * (.7 + .6 * mid) + .62 * Math.exp(-d / 26) * (.5 + mid))
      for (const [r, a] of [[11, .42], [21, .30], [33, .2], [47, .12]]) { const w = 1.0 + noise(X / 30 + r, Y / 30) * 1.3; lay(INK, a * smooth(w, w * .25, Math.abs(d - r - (mid - .5) * 5)) * smooth(.36, .56, fbm(X / 42 + r, Y / 42 - r, 3))) }
      // brushed swell
      const wv = Math.sin((Y + Math.sin(X / 34 + big * 9) * 5 + mid * 26) / 5.4); lay([.3, .38, .44], .3 * smooth(.86, .99, wv) * smooth(.54, .66, fbm(X / 70 + 31, Y / 22, 4)) * smooth(30, 70, d))
    } else {
      lay([.86, .81, .73], .16 + .3 * mid)
      let mine = 0; for (let k = 0; k < 4; k++) { const r = samp(sd[k + 1], x + jx * S, y + jy * S); if (r < 9) { const ins = smooth(3, -2, r); mine = Math.max(mine, ins); const pool = fbm(X / 85 + k * 9, Y / 85, 4), rim = .45 + 1.1 * smooth(.35, .65, fbm(X / 48 + k * 5, Y / 48 + 40, 3)); lay(pig[k], ins * (.10 + .62 * smooth(.30, .72, pool) + .3 * (gran - .45) + rim * (.38 * Math.exp(Math.min(0, r) / 7) + .24 * Math.exp(Math.min(0, r) / 30)))); { const q = Math.abs(pool - .5); lay(pig[k], ins * .22 * smooth(.022, .002, q)) } ; if (d < -3) { const w = 1.5 + noise(X / 17, Y / 17); lay(INK, .62 * smooth(w, w * .3, Math.abs(r)) * smooth(.3, .5, fbm(X / 9 + k, Y / 9, 2))) } } }
      lay([.52, .5, .5], (1 - mine) * (.10 + .34 * smooth(.35, .7, big) + .3 * Math.exp(d / 14)))
    }
    // coast: a loaded brush that swells and thins
    const cw = .7 + 3.1 * fbm(X / 44 + 3, Y / 44, 3) ** 1.7 * 1.6, off = d + .4
    cover(INK, .93 * smooth(cw + .55, cw - .5, Math.abs(off)) * (.72 + .4 * gran)); lay(INK, .3 * Math.exp(-Math.abs(d) / 3.2))
    if (d < 4) { lay([1, .985, .96], er[i] * .2); if (er[i] > 0) for (let k = 0; k < 3; k++) c[k] = mix(c[k], .93 * [1, .955, .87][k] * ptone, er[i] * .34); cover(INK, mt[i] * .86 * (.7 + .5 * gran)) }
    const o = samp(on, x + jx * S * .28, y + jy * S * .28); if (o > .01) cover([.16, .17, .2], o * smooth(.22, .55, gran + .12) * .62)
    // vignette of old stains
    const vx = (X + X0 - 960) / 1450, vy = (Y + Y0 - 540) / 860; lay([.62, .52, .4], smooth(.45, 1.35, vx * vx + vy * vy + (big - .5) * .5) * .42)
    const sp = noise(X * .23 + 91, Y * .23) * noise(X * .61, Y * .61 + 13); if (sp > .86) cover(INK, .5)
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round(clamp(c[k]) * 255)
  }
  parentPort.close()
}
