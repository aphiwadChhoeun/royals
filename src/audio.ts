/* Everything you hear is synthesised: brush noise, wood-block stamps, a taiko and a plucked zither. */
let ctx: AudioContext | null = null, out: GainNode, wet: GainNode, noise: AudioBuffer, on = true, music = 0
const plucks = new Map<number, AudioBuffer>()
export function setSound(v: boolean) { on = v; if (ctx) out.gain.setTargetAtTime(v ? .7 : 0, ctx.currentTime, .05); if (v) startMusic() }
/** Browsers only allow audio after a gesture. */
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return }
  try { ctx = new AudioContext() } catch { return }
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.connect(ctx.destination)
  out = ctx.createGain(); out.gain.value = on ? .7 : 0; out.connect(lim)
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const ir = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate); for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3.2 }
  const cv = ctx.createConvolver(); cv.buffer = ir; wet = ctx.createGain(); wet.gain.value = .32; wet.connect(cv); cv.connect(out)
  if (on) startMusic()
}
function hiss(at: number, dur: number, f0: number, f1: number, g: number, q = .8) {
  if (!ctx || !on) return; const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain()
  s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + dur * .25); a.gain.exponentialRampToValueAtTime(.0008, t + dur)
  s.connect(f).connect(a); a.connect(out); a.connect(wet); s.start(t, Math.random() * .8); s.stop(t + dur + .02)
}
function thud(at: number, f: number, dur: number, g: number) {
  if (!ctx || !on) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + .05)
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(a); a.connect(out); a.connect(wet); o.start(t); o.stop(t + dur + .02)
}
function pluck(at: number, midi: number, g: number) { // Karplus-Strong
  if (!ctx || !on) return; let b = plucks.get(midi)
  if (!b) { const sr = ctx.sampleRate, n = Math.round(sr / (440 * 2 ** ((midi - 69) / 12))), len = sr * 2.2 | 0, r = new Float32Array(n).map(() => Math.random() * 2 - 1); b = ctx.createBuffer(1, len, sr); const d = b.getChannelData(0); let p = 0; for (let i = 0; i < len; i++) { const q = (p + 1) % n; d[i] = r[p]; r[p] = (r[p] * .52 + r[q] * .48) * .9965; p = q } plucks.set(midi, b) }
  const s = ctx.createBufferSource(), a = ctx.createGain(), t = ctx.currentTime + at; s.buffer = b; a.gain.value = g; s.connect(a); a.connect(out); a.connect(wet); s.start(t)
}
const SCALE = [50, 51, 55, 57, 58, 62, 63, 67, 69, 70, 74] // in-sen: spare, courtly, slightly ominous
function startMusic() {
  if (music || !ctx) return; let i = 5
  const phrase = () => { if (on && ctx?.state === 'running' && !document.hidden) { const n = 2 + (Math.random() * 4 | 0); let t = 0; for (let k = 0; k < n; k++) { i = Math.max(0, Math.min(SCALE.length - 1, i + (Math.random() * 5 | 0) - 2)); pluck(t, SCALE[i], .07 + Math.random() * .05); if (Math.random() < .22) pluck(t + .02, SCALE[Math.max(0, i - 5)], .06); t += [.32, .48, .64, .96][Math.random() * 4 | 0] } } music = window.setTimeout(phrase, 3800 + Math.random() * 5200) }
  music = window.setTimeout(phrase, 1200)
}
export const sfx = {
  hover: () => hiss(0, .05, 3400, 2600, .018),
  draw: () => { hiss(0, .16, 1500, 5200, .15); hiss(.09, .06, 4200, 2600, .1) },
  secret: () => { hiss(0, .3, 700, 2600, .13); pluck(.02, 51, .16) },
  brush: () => hiss(0, .34, 900, 2900, .2, .6),
  stamp: () => { thud(0, 92, .26, .75); hiss(0, .05, 1900, 700, .35); },
  takeover: () => { hiss(0, .22, 5200, 700, .34, 1.2); thud(.2, 62, .55, .9); hiss(.2, .07, 1500, 500, .4) },
  bonus: () => [62, 67, 70, 74].forEach((m, i) => pluck(.06 * i, m, .2)),
  turn: () => { pluck(0, 57, .17); pluck(.09, 62, .17) },
  period: () => { thud(0, 48, 1.1, 1); thud(.42, 48, 1.1, .75); thud(.62, 55, .9, .6); thud(.82, 48, 1.5, 1) },
  win: () => { [50, 57, 62, 67, 70, 74].forEach((m, i) => pluck(.1 * i, m, .24)); thud(0, 48, 1.4, .9); thud(.7, 48, 1.6, .9) },
  no: () => { thud(0, 120, .1, .3) },
}
