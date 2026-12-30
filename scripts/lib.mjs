// Tiny software-painting toolkit shared by the bake scripts.
import sharp from 'sharp'
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  return mix(mix(h2(xi, yi), h2(xi + 1, yi), u), mix(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v)
}
export function fbm(x, y, o = 5) { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.01 + 9.7; a *= .5 } return s / n }
export function blur(src, w, h, sigma) {
  if (sigma < .3) return Float32Array.from(src)
  const r = Math.ceil(sigma * 3), k = []; let sum = 0
  for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); sum += v }
  const t = new Float32Array(w * h), o = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * src[y * w + clamp(x + i, 0, w - 1)]; t[y * w + x] = s / sum }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * t[clamp(y + i, 0, h - 1) * w + x]; o[y * w + x] = s / sum }
  return o
}
export async function loadRGB(file, box, scale) {
  let p = sharp(file); if (box) p = p.extract(box)
  const w = Math.round((box?.width ?? 0) * scale), h = Math.round((box?.height ?? 0) * scale)
  const { data, info } = await p.resize(w, h, { kernel: 'cubic' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const ch = [0, 1, 2].map(c => { const a = new Float32Array(info.width * info.height); for (let i = 0; i < a.length; i++) a[i] = data[i * 3 + c] / 255; return a })
  return { ch, w: info.width, h: info.height }
}
export async function saveRGBA(file, w, h, fn, opt = { quality: 88, alphaQuality: 95 }) {
  const b = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y, y * w + x), i = (y * w + x) * 4; for (let k = 0; k < 4; k++) b[i + k] = Math.round(clamp(c[k]) * 255) }
  const s = sharp(b, { raw: { width: w, height: h, channels: 4 } })
  await (file.endsWith('.png') ? s.png() : s.webp(opt)).toFile(file)
}
// exact euclidean distance transform (Felzenszwalb): distance to nearest pixel where on(i) is true
export function edt(on, w, h) {
  const INF = 1e12, f = new Float64Array(w * h); for (let i = 0; i < f.length; i++) f[i] = on(i) ? 0 : INF
  const pass = (n, get, set) => {
    const v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF
    for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = ((get(q) + q * q) - (get(p) + p * p)) / (2 * q - 2 * p) } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + get(v[k]) } for (let q = 0; q < n; q++) set(q, d[q])
  }
  for (let x = 0; x < w; x++) pass(h, q => f[q * w + x], (q, v) => { f[q * w + x] = v })
  for (let y = 0; y < h; y++) pass(w, q => f[y * w + q], (q, v) => { f[y * w + q] = v })
  return Float32Array.from(f, Math.sqrt)
}
