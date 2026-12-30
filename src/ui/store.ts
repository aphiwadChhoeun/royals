import { useSyncExternalStore } from 'react'
import { chooseAction } from '../game/ai'
import { CITIES, COST, COUNTRY_LIMIT, INTRIGUE_LIMIT, POSITIONS, TITLE_NAME, type Country } from '../game/data'
import { apply, blocked, countryShape, drawOptions, intrigueNeed, intrigueShape, intrigueSuits, newGame, paymentHasChoice, suggestPayment, type Action, type GameEvent, type Payment, type PeriodRow, type PlayerSetup, type State, type TitleRow } from '../game/engine'
import { setSound, sfx, unlock } from '../audio'
import { HOUSES } from './theme'

export type Ceremony = { kind: 'period'; period: number; rows: PeriodRow[] } | { kind: 'titles'; rows: TitleRow[] } | { kind: 'final' }
export interface LogLine { id: number; player: number; text: string }
export interface UI {
  screen: 'title' | 'game'; game: State | null
  /** whose hand is on the table */
  view: number; curtain: boolean
  /** cards picked for the open payment or for discarding */
  pick: Payment; paying: number | null
  ceremony: Ceremony | null; log: LogLine[]; undo: number
  speed: number; sound: boolean; modal: 'rules' | 'log' | 'menu' | null; hot: Country | null; focus: boolean
}
const KEY = 'royals.save.v1', PREF = 'royals.prefs.v1'
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } }
const write = (k: string, v: unknown) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode: play on without saving */ } }
const prefs = read<{ speed: number; sound: boolean }>(PREF)
const none: Payment = { cards: [], intrigue: [] }

let ui: UI = { screen: 'title', game: null, view: 0, curtain: false, pick: none, paying: null, ceremony: null, log: [], undo: 0, speed: prefs?.speed ?? 1, sound: prefs?.sound ?? true, modal: null, hot: null, focus: false }
const subs = new Set<() => void>()
const set = (p: Partial<UI>) => { ui = { ...ui, ...p }; subs.forEach(f => f()) }
export const get = () => ui
export const useUI = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), get)

/** Visual side effects, registered by the table once it is mounted. `before` runs while the old DOM is still there. */
export interface Director { before(e: GameEvent[], prev: State, next: State): void; wipe(mid: () => void): void }
let director: Director | null = null
export const direct = (d: Director | null) => { director = d }

let history: { game: State; log: LogLine[] }[] = [], queue: Ceremony[] = [], timer = 0, lineId = 0
const human = (s: State) => !s.players[s.turn].ai
export const myTurn = (u: UI) => !!u.game && u.game.phase !== 'over' && human(u.game) && u.view === u.game.turn && !u.curtain && !u.ceremony
const houseOf = (s: State, i: number) => HOUSES[s.players[i].color].name

function narrate(s: State, ev: GameEvent[]): LogLine[] {
  const out: LogLine[] = [], say = (player: number, text: string) => out.push({ id: ++lineId, player, text })
  for (const e of ev) {
    if (e.type === 'occupy') { const q = POSITIONS[e.pos], b = ev.find(x => x.type === 'banish'); say(e.player, `${e.takeover && b?.type === 'banish' ? `ousts House ${houseOf(s, b.victim)} as` : 'becomes'} ${TITLE_NAME[q.title]} of ${CITIES[q.city].name}`) }
    else if (e.type === 'bonus') say(e.player, `takes a ${e.seal.kind === 'noble' ? 'Noble House' : e.seal.kind} bonus, ${e.seal.vp} points`)
    else if (e.type === 'finalRound') say(-1, 'The last period is ending. Everyone finishes this round.')
    else if (e.type === 'period') say(-1, `Period ${e.period + 1} is scored`)
  }
  return out
}
function commit(a: Action): boolean {
  const g = ui.game; if (!g) return false
  let r; try { r = apply(g, a) } catch (e) { console.warn(e); sfx.no(); return false }
  const { state, events } = r
  if (a.type === 'occupy') history.push({ game: g, log: ui.log }); else history = []
  director?.before(events, g, state)
  const log = [...ui.log, ...narrate(state, events)].slice(-120)
  for (const e of events) { if (e.type === 'period') queue.push({ kind: 'period', period: e.period, rows: e.rows }); if (e.type === 'titles') queue.push({ kind: 'titles', rows: e.rows }); if (e.type === 'over') queue.push({ kind: 'final' }) }
  const next = state.players[state.turn], turned = state.turn !== g.turn || state.phase === 'over', humans = state.players.filter(p => !p.ai).length
  const pass = turned && state.phase !== 'over' && !next.ai && humans > 1 && ui.view !== state.turn
  set({ game: state, log, paying: null, pick: none, undo: history.length, curtain: ui.curtain || pass })
  write(KEY, state.phase === 'over' ? null : { game: state, view: ui.view, log })
  if (turned && !next.ai && state.phase !== 'over' && !queue.length) sfx.turn()
  if (queue.length && !ui.ceremony) window.setTimeout(() => raise(), 650 / ui.speed)
  else pump(a.type === 'occupy' ? 950 : a.type === 'endTurn' || a.type === 'discard' ? 420 : 330)
  return true
}
function raise() {
  const c = queue.shift(); if (!c) { set({ ceremony: null }); pump(300); return }
  const show = () => { set({ ceremony: c }); c.kind === 'final' ? sfx.win() : sfx.period() }
  ui.ceremony || !director ? show() : director.wipe(show)
}
function pump(delay: number) {
  clearTimeout(timer); const g = ui.game
  if (!g || ui.screen !== 'game' || g.phase === 'over' || !g.players[g.turn].ai || ui.ceremony || queue.length || ui.modal === 'menu') return
  timer = window.setTimeout(() => { const x = ui.game; if (x && x.players[x.turn].ai && !ui.ceremony) commit(chooseAction(x)) }, delay / ui.speed)
}

export const act = {
  start(setup: PlayerSetup[], seed?: number) {
    unlock(); history = []; queue = []; clearTimeout(timer)
    const k = Math.floor(Math.random() * setup.length), seats = [...setup.slice(k), ...setup.slice(0, k)], game = newGame(seats, seed), humans = seats.filter(p => !p.ai).length, view = Math.max(0, seats.findIndex(p => !p.ai))
    const go = () => { set({ screen: 'game', game, view, curtain: humans > 1 && !seats[0].ai, log: [], pick: none, paying: null, ceremony: null, undo: 0, modal: null }); write(KEY, { game, view, log: [] }); pump(1100) }
    sfx.brush(); go()
  },
  resume() { const s = read<{ game: State; view: number; log: LogLine[] }>(KEY); if (!s?.game) return; unlock(); history = []; queue = []; lineId = Math.max(0, ...s.log.map(l => l.id)); set({ screen: 'game', game: s.game, view: s.view, log: s.log, curtain: s.game.players.filter(p => !p.ai).length > 1 && human(s.game), pick: none, paying: null, ceremony: null, undo: 0, modal: null }); pump(900) },
  hasSave: () => !!read<{ game: State }>(KEY)?.game,
  quit() { clearTimeout(timer); queue = []; history = []; set({ screen: 'title', game: null, ceremony: null, modal: null, paying: null, pick: none, hot: null }) },
  lift() { const g = ui.game; if (g) { set({ curtain: false, view: g.turn }); sfx.turn() } },
  next() { raise() },
  draw(from: number | 'deck' | 'intrigue') {
    const g = ui.game; if (!g || !myTurn(ui)) return
    const o = drawOptions(g); if (from === 'intrigue' ? !o.intrigue : !o.country || (from === 'deck' && !g.deck.length) || (typeof from === 'number' && !g.display[from])) return
    unlock(); commit(from === 'deck' ? { type: 'drawDeck' } : from === 'intrigue' ? { type: 'drawIntrigue' } : { type: 'drawDisplay', index: from })
  },
  /** Click a position: play at once when there is nothing to decide, otherwise open the payment. */
  claim(pos: number) {
    const g = ui.game; if (!g || !myTurn(ui) || g.phase !== 'play') return
    if (blocked(g, g.turn, pos)) { sfx.no(); return }
    const pay = suggestPayment(g, g.turn, pos), wild = pay.cards.some(c => c !== POSITIONS[pos].country) || pay.intrigue.length > (g.owner[pos] === null ? 0 : POSITIONS[pos].title === 'king' ? 2 : 1)
    if (!wild && !paymentHasChoice(g, g.turn, pos)) commit({ type: 'occupy', pos, pay }); else { sfx.draw(); set({ paying: pos, pick: pay }) }
  },
  pay() { if (ui.paying !== null) commit({ type: 'occupy', pos: ui.paying, pay: ui.pick }) },
  cancel() { set({ paying: null, pick: none }) },
  /** Select or deselect a card while paying or discarding. Picking past the limit swaps out an earlier pick. */
  toggle(card: Country | number, picked: boolean) {
    const g = ui.game; if (!g || !myTurn(ui)) return
    const me = g.players[g.turn], swap = <T,>(sel: T[], x: T, lim: number, group: (y: T) => boolean) => {
      const s = sel.slice(); if (picked) { s.splice(s.indexOf(x), 1); return s }
      if (lim <= 0) return s
      if (s.filter(group).length >= lim) { const k = s.findIndex(y => group(y) && y !== x); s.splice(k < 0 ? s.findIndex(group) : k, 1) }
      s.push(x); return s
    }
    let { cards, intrigue } = ui.pick
    if (g.phase === 'discard') typeof card === 'number' ? (intrigue = swap(intrigue, card, me.intrigue.length - INTRIGUE_LIMIT, () => true)) : (cards = swap(cards, card, me.hand.length - COUNTRY_LIMIT, () => true))
    else if (ui.paying !== null) {
      const q = POSITIONS[ui.paying]
      if (typeof card === 'number') { const sh = intrigueShape(me.intrigue, q.country, intrigueNeed(g, g.turn, q.id)), own = intrigueSuits(card, q.country); intrigue = swap(intrigue, card, own ? sh.own : sh.wild, y => intrigueSuits(y, q.country) === own) }
      else { if (card === q.country) return; cards = swap(cards, card, countryShape(me.hand, q.country, COST[q.title]).wild, y => y !== q.country) }
    } else return
    sfx.hover(); set({ pick: { cards, intrigue } })
  },
  discard() { commit({ type: 'discard', ...ui.pick }) },
  end() { const g = ui.game; if (g && myTurn(ui) && g.phase === 'play') { sfx.brush(); commit({ type: 'endTurn' }) } },
  undo() { const h = history.pop(); if (!h) return; sfx.draw(); set({ game: h.game, log: h.log, undo: history.length, paying: null, pick: none }); write(KEY, { game: h.game, view: ui.view, log: h.log }) },
  speed(speed: number) { set({ speed }); write(PREF, { speed, sound: ui.sound }) },
  sound(sound: boolean) { unlock(); setSound(sound); set({ sound }); write(PREF, { speed: ui.speed, sound }) },
  modal(modal: UI['modal']) { set({ modal }); if (!modal) pump(300) },
  /** Glow a country on the map; with `focus`, also fade the other cities. */
  hot(hot: Country | null, focus = false) { if (hot !== ui.hot || focus !== ui.focus) set({ hot, focus }) },
}
setSound(ui.sound)
if (import.meta.env.DEV) Object.assign(window, { royals: { get, act, set, commit } })
