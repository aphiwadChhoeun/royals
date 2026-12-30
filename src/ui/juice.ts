/* Turns rules events into motion. Reads the old DOM for start points, never blocks input. */
import { POSITIONS, type Country } from '../game/data'
import type { GameEvent, State } from '../game/engine'
import type { Fx } from '../gfx/fx'
import { toStage, viewport, type InkStage } from '../gfx/ink'
import { sfx } from '../audio'
import { origins } from './Hand'
import { get } from './store'
import { HOUSES, PIGMENT } from './theme'

const q = (s: string) => document.querySelector<HTMLElement>(s)
const mid = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const after = (ms: number, f: () => void) => window.setTimeout(f, calm ? 0 : ms)

/** Clone an element and send it along an arc, optionally trailing ink. */
function fly(el: Element, from: DOMRect, to: readonly [number, number], o: { ms: number; end: number; lift?: number; spin?: number; fade?: boolean; fx?: Fx; ink?: string; delay?: number }) {
  if (calm) return
  const c = el.cloneNode(true) as HTMLElement, layer = q('.flights')!, s = viewport.scale, [fx, fy] = mid(from), dx = to[0] - fx, dy = to[1] - fy, lift = (o.lift ?? 60) * s
  const w = (el as HTMLElement).offsetWidth || from.width / s, h = (el as HTMLElement).offsetHeight || from.height / s
  c.removeAttribute('data-market'); Object.assign(c.style, { position: 'fixed', left: `${fx - w / 2}px`, top: `${fy - h / 2}px`, width: `${w}px`, height: `${h}px`, margin: '0', animation: 'none', transition: 'none', opacity: '0' }); layer.append(c)
  const pt = (t: number) => [dx * t, dy * t - Math.sin(Math.PI * t) * lift] as const
  const fr = Array.from({ length: 13 }, (_, i) => { const t = i / 12, [x, y] = pt(t); return { transform: `translate(${x}px,${y}px) rotate(${(o.spin ?? 0) * t}deg) scale(${s * (1 + (o.end - 1) * t)})`, opacity: o.fade && t > .72 ? 1 - (t - .72) / .28 : 1 } })
  const a = c.animate(fr, { duration: o.ms, delay: o.delay ?? 0, easing: 'cubic-bezier(.35,.05,.25,1)' }); const done = () => c.remove(); a.onfinish = done; a.oncancel = done
  if (o.fx && o.ink) { const pen = o.fx.pen(o.ink), t0 = performance.now() + (o.delay ?? 0); const step = () => { const p = a.effect?.getComputedTiming().progress; if (p == null || a.playState === 'finished') { if (performance.now() < t0 + 20) return void requestAnimationFrame(step); pen.lift(); return } const [x, y] = pt(p); pen.to(fx + x, fy + y, 13 * s * Math.sin(Math.PI * Math.min(1, p + .12))); requestAnimationFrame(step) }; requestAnimationFrame(step) }
}
export function makeDirector(ink: () => InkStage | null, fx: () => Fx | null) {
  const bleed = (x: number, y: number, c: [number, number, number], r: number, ms?: number, a?: number) => { const [sx, sy] = toStage(x, y); ink()?.bloom(sx, sy, c, r, ms, a) }
  const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
  return {
    wipe: (f: () => void) => { const x = fx(); x ? x.wipe(f) : f() },
    before(events: GameEvent[], prev: State, next: State) {
      const ui = get(), speed = ui.speed > 1 ? .55 : 1, F = fx() ?? undefined
      let bonus = 0
      for (const e of events) {
        if (e.type === 'draw' || e.type === 'drawIntrigue') {
          const secret = e.type === 'drawIntrigue', src = q(`[data-market="${secret ? 'intrigue' : (e as { from: string | number }).from}"] .card`); if (!src) continue
          const r = src.getBoundingClientRect(); secret ? sfx.secret() : sfx.draw()
          if (e.player === ui.view) { const n = secret ? prev.players[e.player].intrigue.filter(x => x === e.card).length : prev.players[e.player].hand.filter(x => x === e.card).length; origins.set(secret ? `i${e.card}-${n}` : `${e.card}-${n}`, r) }
          else { const p = q(`[data-panel="${e.player}"]`); if (p) fly(src, r, mid(p.getBoundingClientRect()), { ms: 380 * speed, end: .3, spin: 24, fade: true, lift: 40 }) }
        } else if (e.type === 'banish') {
          const tok = q(`[data-pos="${e.pos}"] .token`), city = q(`[data-city="${POSITIONS[e.pos].city}"]`); if (!tok || !city) continue
          const r = tok.getBoundingClientRect(), c = city.getBoundingClientRect(); sfx.takeover()
          fly(tok, r, [c.left + 12 * viewport.scale, c.bottom - 24 * viewport.scale], { ms: 460 * speed, end: .5, spin: -260, lift: 120 }); const [x, y] = mid(r); F?.splash(x, y, '#8f2018', 1.15 * viewport.scale + .2); bleed(x, y, [.72, .16, .12], 170, 2600)
        } else if (e.type === 'occupy') {
          const pos = q(`[data-pos="${e.pos}"]`), panel = q(`[data-panel="${e.player}"] .token`), h = HOUSES[next.players[e.player].color]; if (!pos) continue
          const to = mid(pos.getBoundingClientRect()); if (!e.takeover) sfx.brush()
          if (panel) fly(panel, panel.getBoundingClientRect(), to, { ms: 270 * speed, end: .68, lift: 90, spin: 180, fx: F, ink: h.ink })
          // spent cards sink into the city
          if (e.player === ui.view) { const used = new Map<string, number>(), hand = prev.players[e.player]; for (const c of e.pay.cards) used.set(c, (used.get(c) ?? 0) + 1); let k = 0; for (const [c, n] of used) { const tot = hand.hand.filter(x => x === c).length; for (let i = 0; i < n; i++) { const el = q(`[data-hand="${c}-${tot - 1 - i}"] .card`); if (el) fly(el, el.getBoundingClientRect(), to, { ms: 340, end: .28, spin: 40, fade: true, delay: k++ * 22, lift: 30 }) } } for (const c of new Set(e.pay.intrigue)) { const el = q(`[data-hand="i${c}-0"] .card`); if (el) fly(el, el.getBoundingClientRect(), to, { ms: 400, end: .28, spin: -50, fade: true, lift: 60 }) } }
          after(250 * speed, () => { sfx.stamp(); F?.splash(to[0], to[1], h.ink === '#f8f3e6' ? '#8d929c' : h.ink, .8 * viewport.scale + .25); bleed(to[0], to[1], h.wash, e.takeover ? 230 : 190); pos.closest('.city')?.animate([{ transform: 'translate(-50%,-50%) scale(1.09)' }, { transform: 'translate(-50%,-50%) scale(.985)', offset: .45 }, { transform: 'translate(-50%,-50%)' }], { duration: 300, easing: 'ease-out' }) })
        } else if (e.type === 'bonus') {
          const s = e.seal, src = s.kind === 'city' ? q(`[data-city="${s.city}"] .cbonus .seal`) : s.kind === 'country' ? q(`[data-plate="${s.country}"] .shields .seal:not(.dim)`) : q('.titles footer .seal:not(.dim)'), p = q(`[data-panel="${e.player}"] .score`); if (!src || !p) continue
          const to = mid(p.getBoundingClientRect()), d = 300 + bonus++ * 240, big = s.kind !== 'city', c = s.country ? PIGMENT[s.country as Country] : '#23303c'
          fly(src, src.getBoundingClientRect(), to, { ms: 620 * speed, end: big ? 1.5 : 1.1, delay: d * speed, lift: 150, spin: 360, fx: F, ink: c })
          after(d * speed + (big ? 0 : 120), sfx.bonus)
          after((d + 600) * speed, () => { const el = document.createElement('b'); el.className = 'plus'; el.textContent = `+${s.vp}`; el.style.cssText = `left:${to[0]}px;top:${to[1]}px;font-size:${(big ? 62 : 44) * viewport.scale}px`; q('.flights')?.append(el); window.setTimeout(() => el.remove(), 1100); if (big) F?.splash(to[0], to[1], c, .9); bleed(to[0], to[1], hex(c), 130, 1600) })
        } else if (e.type === 'finalRound') sfx.period()
      }
    },
  }
}
