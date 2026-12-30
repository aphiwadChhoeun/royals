import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { CITIES, COST, COUNTRIES, COUNTRY_LIMIT, COUNTRY_NAME, INTRIGUE_LIMIT, POSITIONS, TITLE_NAME, type Country } from '../game/data'
import { blocked, count, drawOptions, intrigueNeed, validPayment, type State } from '../game/engine'
import { viewport } from '../gfx/ink'
import { Brush, CardBack, CountryCard, IntrigueCard } from './bits'
import { act, myTurn, useUI } from './store'
import { HOUSES } from './theme'

/** Where a newly drawn card should fly in from; filled by the director just before the state changes. */
export const origins = new Map<string, DOMRect>()
export function Hand({ g }: { g: State }) {
  const ui = useUI(), p = g.players[ui.view], mine = myTurn(ui), sel = mine && (ui.paying !== null || g.phase === 'discard')
  const items: { key: string; node: ReactNode; gap: number; card: Country | number; up: boolean; lock: boolean }[] = []
  let first = true
  for (const c of COUNTRIES) { const n = count(p.hand, c), m = sel ? count(ui.pick.cards, c) : 0; for (let k = 0; k < n; k++) items.push({ key: `${c}-${k}`, node: <CountryCard c={c} />, gap: k === 0 && !first ? 1 : 0, card: c, up: k >= n - m, lock: ui.paying !== null && POSITIONS[ui.paying].country === c }); if (n) first = false }
  for (let i = 0; i < 6; i++) { const n = count(p.intrigue, i), m = sel ? count(ui.pick.intrigue, i) : 0; for (let k = 0; k < n; k++) items.push({ key: `i${i}-${k}`, node: <IntrigueCard i={i} />, gap: k === 0 && !first ? 1 : 0, card: i, up: k >= n - m, lock: false }); if (n) first = false }
  const gaps = items.reduce((n, x) => n + x.gap, 0), W = 930, step = items.length > 1 ? Math.min(74, (W - 112 - gaps * 16) / (items.length - 1)) : 0, tot = step * Math.max(0, items.length - 1) + gaps * 16 + 112
  let x = (W - tot) / 2
  return <div className={`hand ${sel ? 'selecting' : ''} ${ui.curtain ? 'veiled' : ''}`} aria-label="Your hand">
    {!ui.curtain && items.map((it, i) => { x += it.gap * 16; const at = x; x += step; const mid = items.length > 1 ? i / (items.length - 1) - .5 : 0; return <HandCard key={`${ui.view}-${it.key}`} id={it.key} x={at} y={Math.abs(mid) ** 2 * 22} r={mid * 7} up={it.up} z={i} enabled={sel && !it.lock} onClick={() => act.toggle(it.card, it.up)} hot={typeof it.card === 'string' ? it.card : null} label={typeof it.card === 'string' ? `${COUNTRY_NAME[it.card]} card` : 'Intrigue card'}>{it.node}</HandCard> })}
    {!items.length && !ui.curtain && <p className="empty">Your hand is empty</p>}
  </div>
}
function HandCard({ id, x, y, r, up, z, enabled, onClick, children, hot, label }: { id: string; x: number; y: number; r: number; up: boolean; z: number; enabled: boolean; onClick: () => void; children: ReactNode; hot: Country | null; label: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!, inner = el.firstElementChild as HTMLElement, from = origins.get(id); if (!from) return; origins.delete(id)
    const to = el.getBoundingClientRect(), s = viewport.scale, dx = (from.left + from.width / 2 - to.left - to.width / 2) / s, dy = (from.top + from.height / 2 - to.top - to.height / 2) / s
    inner.animate([{ transform: `translate(${dx}px,${dy}px) rotate(-8deg) scale(1.02)` }, { transform: `translate(${dx * .4}px,${dy * .55 - 60}px) rotate(5deg) scale(1.12)`, offset: .5 }, { transform: 'none' }], { duration: 430, easing: 'cubic-bezier(.2,.75,.2,1)' })
  }, [id])
  return <button ref={ref} className={`hcard ${up ? 'up' : ''}`} style={{ transform: `translate(${x}px,${up ? y - 34 : y}px) rotate(${r}deg)`, zIndex: z }} aria-label={label} aria-pressed={enabled ? up : undefined} tabIndex={enabled ? 0 : -1} aria-disabled={!enabled} onClick={enabled ? onClick : undefined} data-hand={id} onPointerEnter={() => hot && act.hot(hot, true)} onPointerLeave={() => act.hot(null)}>{children}</button>
}
export function Market({ g }: { g: State }) {
  const ui = useUI(), o = drawOptions(g), mine = myTurn(ui), c = mine && o.country > 0, i = mine && o.intrigue > 0, k4 = c && g.deck.length > 0
  return <section className={`market ${c ? 'open' : ''}`} aria-label="Cards to draw">
    {g.display.map((d, k) => <button key={k} data-market={k} className={`slot ${c && d ? 'live' : ''}`} disabled={!c || !d} onClick={() => act.draw(k)} aria-label={d ? `Take ${COUNTRY_NAME[d]}` : 'Empty'} onPointerEnter={() => d && act.hot(d, true)} onPointerLeave={() => act.hot(null)}>{d ? <CountryCard key={g.deck.length + d} c={d} className="dealt" /> : <span className="ghost" />}{c && d && <kbd>{k + 1}</kbd>}</button>)}
    <button data-market="deck" className={`slot pile ${k4 ? 'live' : ''}`} disabled={!k4} onClick={() => act.draw('deck')} aria-label="Draw a hidden country card"><CardBack kind="country" /><em>{g.deck.length}</em>{k4 && <kbd>4</kbd>}</button>
    <button data-market="intrigue" className={`slot pile ${i ? 'live' : ''}`} disabled={!i} onClick={() => act.draw('intrigue')} aria-label="Draw an intrigue card"><CardBack kind="intrigue" /><em>{g.intrigueDeck.length}</em>{i && <kbd>5</kbd>}</button>
    <div className="labels"><span>On display</span><span>Country</span><span>Intrigue</span></div>
  </section>
}
export function Actions({ g }: { g: State }) {
  const ui = useUI(), mine = myTurn(ui), p = g.players[g.turn], o = drawOptions(g), h = HOUSES[p.color].name
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.tagName === 'INPUT') return; const u = ui, k = e.key.toLowerCase()
      if (k === 'escape') { if (u.modal) act.modal(null); else if (u.paying !== null) act.cancel(); return }
      if (u.modal || !mine) return
      if (k >= '1' && k <= '3') act.draw(+k - 1); else if (k === '4' || k === 'd') act.draw('deck'); else if (k === '5' || k === 'i') act.draw('intrigue')
      else if (k === 'z' || k === 'u') act.undo()
      else if (k === 'e' || (k === 'enter' && (document.activeElement === document.body || document.activeElement?.hasAttribute('data-market')))) { if (g.phase === 'discard') act.discard(); else if (u.paying !== null) act.pay(); else act.end() }
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  })
  let head = '', sub: ReactNode = '', btn: ReactNode = null
  if (g.phase === 'over') { head = 'The reckoning'; sub = 'The game is over.'; btn = <Brush onClick={act.quit}>New game</Brush> }
  else if (!mine) { head = `House ${h}`; sub = p.ai ? 'is making its move' : 'to play' }
  else if (g.phase === 'draw') { head = 'Draw cards'; sub = o.intrigue ? (g.drawn.country ? '2 more country, or 1 intrigue' : '3 country, or 1 country and 1 intrigue') : `${o.country} more country card${o.country > 1 ? 's' : ''}` }
  else if (g.phase === 'discard') { const a = Math.max(0, p.hand.length - COUNTRY_LIMIT), b = Math.max(0, p.intrigue.length - INTRIGUE_LIMIT), ok = ui.pick.cards.length === a && ui.pick.intrigue.length === b; head = 'Over the limit'; sub = `Discard ${[a && `${a} country`, b && `${b} intrigue`].filter(Boolean).join(' and ')}`; btn = <Brush tone="red" disabled={!ok} onClick={act.discard}>Discard</Brush> }
  else if (ui.paying !== null) { const q = POSITIONS[ui.paying], ok = validPayment(g, g.turn, q.id, ui.pick), nI = intrigueNeed(g, g.turn, q.id); head = `${TITLE_NAME[q.title]} of ${CITIES[q.city].name}`; sub = `Costs ${COST[q.title]} ${COUNTRY_NAME[q.country]}${nI ? ` and ${nI} intrigue` : ''}. Tap cards in your hand to change what you spend.`; btn = <><Brush tone="red" disabled={!ok} onClick={act.pay}>{nI ? 'Oust' : 'Claim'}</Brush><Brush tone="faint" n={3} onClick={act.cancel}>Cancel</Brush></> }
  else { head = 'Your move'; sub = POSITIONS.some(q => !blocked(g, g.turn, q.id)) ? 'Claim any glowing portrait, or end your turn.' : 'Nothing is within reach yet. End your turn to save your cards.'; btn = <><Brush onClick={act.end}>End turn</Brush>{ui.undo > 0 && <Brush tone="faint" n={3} onClick={act.undo}>Undo</Brush>}</> }
  return <section className="actions" aria-live="polite"><h2 key={head}>{head}</h2><p>{sub}</p><div>{btn}</div></section>
}
