/* Foreground ink: flying brush trails, spatter and the full-screen brush wipe. Draws only while something moves. */
interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; c: string; stick: boolean }
interface Stamp { x: number; y: number; r: number; a: number; t: number; life: number; img: HTMLCanvasElement }
interface Trail { pts: { x: number; y: number; w: number; t: number }[]; c: string; done: boolean }
interface Wipe { t: number; dur: number; mid?: () => void }
const cache = new Map<string, HTMLCanvasElement>(), raw = new Map<string, HTMLImageElement>()
const pic = (n: string) => { let i = raw.get(n); if (!i) { i = new Image(); i.src = `./ink/${n}.webp`; raw.set(n, i) } return i }
function tinted(name: string, color: string) {
  const k = name + color, hit = cache.get(k); if (hit) return hit
  const im = pic(name); if (!im.complete || !im.naturalWidth) return null
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d')!
  g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); cache.set(k, c); return c
}
export class Fx {
  private g: CanvasRenderingContext2D; private drops: Drop[] = []; private stamps: Stamp[] = []; private trails: Trail[] = []; private wipes: Wipe[] = []; private raf = 0; private last = 0; private dpr = 1
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(private cv: HTMLCanvasElement) { this.g = cv.getContext('2d')!; this.size(); addEventListener('resize', this.size); for (const n of ['splat1', 'splat2', 'splat3', 'splat4', 'stroke1', 'stroke2', 'stroke3', 'stroke4']) pic(n) }
  private size = () => { this.dpr = Math.min(devicePixelRatio || 1, 1.5); this.cv.width = innerWidth * this.dpr; this.cv.height = innerHeight * this.dpr }
  destroy() { cancelAnimationFrame(this.raf); removeEventListener('resize', this.size) }
  private wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame) } }
  splash(x: number, y: number, color: string, power = 1) {
    if (this.calm) return
    const img = tinted(`splat${1 + (Math.random() * 4 | 0)}`, color); if (img) this.stamps.push({ x, y, r: 74 * power * (.85 + Math.random() * .3), a: Math.random() * 6.28, t: 0, life: 1.1, img })
    for (let i = 0; i < 16 * power; i++) { const a = Math.random() * 6.28, v = (120 + Math.random() ** 2 * 620) * power; this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, r: 1 + Math.random() ** 3 * 6 * power, t: 0, life: .35 + Math.random() * .5, c: color, stick: Math.random() < .4 }) }
    this.wake()
  }
  /** Returns a pen; feed it points and lift() when done. */
  pen(color: string) { const tr: Trail = { pts: [], c: color, done: false }; if (!this.calm) this.trails.push(tr); return { to: (x: number, y: number, w: number) => { tr.pts.push({ x, y, w, t: performance.now() }); this.wake() }, lift: () => { tr.done = true } } }
  wipe(mid?: () => void) { if (this.calm) { mid?.(); return } this.wipes.push({ t: 0, dur: 1.15, mid }); this.wake() }
  private frame = (now: number) => {
    const dt = Math.min(.05, (now - this.last) / 1000), g = this.g; this.last = now
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight)
    for (const s of this.stamps) { s.t += dt; const k = 1 - (1 - Math.min(1, s.t / .16)) ** 3; g.globalAlpha = .82 * (1 - Math.max(0, s.t - .35) / (s.life - .35)); if (g.globalAlpha <= 0) continue; g.save(); g.translate(s.x, s.y); g.rotate(s.a); const r = s.r * k; g.drawImage(s.img, -r, -r, r * 2, r * 2); g.restore() }
    this.stamps = this.stamps.filter(s => s.t < s.life)
    for (const d of this.drops) { d.t += dt; if (!(d.stick && d.t > .22)) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 900 * dt; d.vx *= 1 - 2.4 * dt } g.globalAlpha = Math.max(0, 1 - (d.t / d.life) ** 2); g.fillStyle = d.c; const v = d.stick && d.t > .22 ? 0 : Math.min(3, Math.hypot(d.vx, d.vy) / 260); g.beginPath(); g.ellipse(d.x, d.y, d.r * (1 + v * .6), d.r / (1 + v * .15), Math.atan2(d.vy, d.vx), 0, 7); g.fill() }
    this.drops = this.drops.filter(d => d.t < d.life)
    g.lineCap = 'round'
    for (const tr of this.trails) for (let i = 1; i < tr.pts.length; i++) { const a = tr.pts[i - 1], b = tr.pts[i], age = (now - b.t) / 520; if (age > 1) continue; g.globalAlpha = (1 - age) * .75; g.strokeStyle = tr.c; g.lineWidth = b.w * (1 - age * .7); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke() }
    this.trails = this.trails.filter(t => !t.done || (t.pts.length && now - t.pts[t.pts.length - 1].t < 520))
    for (const w of this.wipes) {
      const was = w.t; w.t += dt / w.dur; if (was < .5 && w.t >= .5) { w.mid?.(); w.mid = undefined }
      const rows = 6, H = innerHeight / rows, ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : 1 - (1 - x) ** 3)
      for (let i = 0; i < rows; i++) { const im = tinted(`stroke${1 + i % 4}`, '#17161b'); if (!im) continue; const o = (i * 37 % 10) / 10 * .16, inn = ease((w.t - o) / .32), out = ease((w.t - .56 - o * .8) / .32), L = innerWidth * 1.9, x0 = -innerWidth * .1 + out * innerWidth * 1.35; g.save(); g.globalAlpha = 1; g.beginPath(); g.rect(x0, i * H - H, Math.max(0, -innerWidth * .1 + inn * innerWidth * 1.35 - x0), H * 3); g.clip(); g.drawImage(im, -innerWidth * .12, i * H - H * .42, L, H * 1.84); g.restore() }
    }
    this.wipes = this.wipes.filter(w => w.t < 1.15)
    g.globalAlpha = 1
    if (this.stamps.length + this.drops.length + this.trails.length + this.wipes.length) this.raf = requestAnimationFrame(this.frame); else { this.raf = 0; g.clearRect(0, 0, innerWidth, innerHeight) }
  }
}
