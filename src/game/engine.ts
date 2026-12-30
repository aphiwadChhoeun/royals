import {
  CITIES, COST, COUNTRIES, COUNTRY_BONUS, COUNTRY_LIMIT, DECK, FIRST_DRAW, INTRIGUES, INTRIGUE_LIMIT, NOBLE_BONUS, PERIOD_VP, POSITIONS,
  REMOVED, TITLES, TITLE_VP, WILD_COUNTRY, WILD_INTRIGUE, citiesOf, rank, type Country, type Title,
} from './data'

/* Pure rules engine: apply(state, action) returns a new state plus the events the UI animates. */

export type Level = 'page' | 'courtier' | 'sovereign'
export interface PlayerSetup { name: string; color: number; ai: Level | null }
export type SealKind = 'city' | 'country' | 'noble' | 'period' | 'title' | 'half'
export interface Seal { kind: SealKind; vp: number; country?: Country; city?: number; title?: Title; period?: number }
export interface Player extends PlayerSetup { hand: Country[]; intrigue: number[]; cubes: number; seals: Seal[]; titles: number[]; turns: number }
export type Phase = 'draw' | 'play' | 'discard' | 'over'
export interface State {
  seed: number; players: Player[]; turn: number; phase: Phase
  /** cards drawn so far this turn */
  drawn: { country: number; intrigue: number }
  deck: Country[]; discard: Country[]; display: (Country | null)[]
  intrigueDeck: number[]; intrigueDiscard: number[]
  owner: (number | null)[]; banished: number[][]
  cityBonus: boolean[]; countryBonus: Record<Country, number[]>; noble: number[]
  /** completed periods, 0..3 */
  period: number
  /** third period is exhausted; the round is being finished */
  finalRound: boolean
  results: PeriodRow[][]; titleResults: TitleRow[]; winners: number[]
}
export interface PeriodRow { country: Country; standings: { player: number; influence: number }[]; awards: { player: number; vp: number }[] }
export interface TitleRow { title: Title; counts: number[]; winners: number[]; vp: number }
/** Exact cards paid: counts per country, and intrigue card types. */
export interface Payment { cards: Country[]; intrigue: number[] }
export type Action =
  | { type: 'drawDisplay'; index: number } | { type: 'drawDeck' } | { type: 'drawIntrigue' }
  | { type: 'occupy'; pos: number; pay: Payment } | { type: 'endTurn' }
  | { type: 'discard'; cards: Country[]; intrigue: number[] }
export type GameEvent =
  | { type: 'draw'; player: number; from: 'deck' | number; card: Country } | { type: 'drawIntrigue'; player: number; card: number }
  | { type: 'reshuffleIntrigue' } | { type: 'banish'; pos: number; victim: number; by: number }
  | { type: 'occupy'; player: number; pos: number; pay: Payment; takeover: boolean } | { type: 'bonus'; player: number; seal: Seal }
  | { type: 'discarded'; player: number; count: number } | { type: 'refill'; index: number; card: Country }
  | { type: 'finalRound' } | { type: 'period'; period: number; rows: PeriodRow[] } | { type: 'titles'; rows: TitleRow[] }
  | { type: 'turn'; player: number } | { type: 'over'; winners: number[] }

export class RuleError extends Error {}
function need(ok: unknown, msg: string): asserts ok { if (!ok) throw new RuleError(msg) }

function rand(s: State) { // mulberry32, state carried in the save
  s.seed = (s.seed + 0x6d2b79f5) >>> 0
  let t = s.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function shuffle<T>(s: State, a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

export function newGame(setup: PlayerSetup[], seed = (Math.random() * 2 ** 32) >>> 0): State {
  const n = setup.length
  need(n >= 2 && n <= 5, 'Royals is for 2 to 5 players')
  const s: State = {
    seed, turn: 0, phase: 'draw', drawn: { country: 0, intrigue: 0 },
    players: setup.map(p => ({ ...p, hand: [], intrigue: [], cubes: n === 2 ? 46 : 36, seals: [], titles: TITLES.map(() => 0), turns: 0 })),
    deck: [], discard: [], display: [], intrigueDeck: [], intrigueDiscard: [],
    owner: POSITIONS.map(() => null), banished: CITIES.map(() => []), cityBonus: CITIES.map(() => true),
    countryBonus: { france: [...COUNTRY_BONUS.france], britain: [...COUNTRY_BONUS.britain], spain: [...COUNTRY_BONUS.spain], german: [...COUNTRY_BONUS.german] },
    noble: n === 2 ? [8] : [...NOBLE_BONUS], period: 0, finalRound: false, results: [], titleResults: [], winners: [],
  }
  s.deck = shuffle(s, COUNTRIES.flatMap(c => Array<Country>(DECK[c] - REMOVED[n][c]).fill(c)))
  s.intrigueDeck = shuffle(s, INTRIGUES.flatMap((_, i) => [i, i, i, i]))
  s.display = [s.deck.pop()!, s.deck.pop()!, s.deck.pop()!]
  return s
}

/** What may still be drawn this turn. */
export function drawOptions(s: State) {
  if (s.phase !== 'draw') return { country: 0, intrigue: 0 }
  const p = s.players[s.turn], d = s.drawn
  if (p.turns === 0) return { country: FIRST_DRAW[s.players.length][s.turn] - d.country, intrigue: 0 }
  if (d.intrigue) return { country: 1 - d.country, intrigue: 0 }
  return { country: 3 - d.country, intrigue: d.country <= 1 ? 1 : 0 }
}
export const count = <T,>(a: readonly T[], x: T) => { let n = 0; for (const v of a) if (v === x) n++; return n }
const suits = (i: number, c: Country) => INTRIGUES[i][0] === c || INTRIGUES[i][1] === c
export const intrigueSuits = suits
export const intrigueNeed = (s: State, player: number, pos: number) =>
  s.owner[pos] === null || s.owner[pos] === player ? 0 : POSITIONS[pos].title === 'king' ? 2 : 1

/** Cards of the country count one each; every missing card is covered by any three others. */
export function countryShape(hand: readonly Country[], c: Country, cost: number) {
  const own = Math.min(count(hand, c), cost), wild = (cost - own) * WILD_COUNTRY
  return { own, wild, ok: hand.length - count(hand, c) >= wild || wild === 0 }
}
export function intrigueShape(hand: readonly number[], c: Country, n: number) {
  const m = hand.filter(i => suits(i, c)).length, own = Math.min(m, n), wild = (n - own) * WILD_INTRIGUE
  return { own, wild, ok: wild === 0 || hand.length - m >= wild }
}
export type Block = null | 'yours' | 'cards' | 'intrigue' | 'cubes'
/** Why a position can't be taken right now, or null if it can. */
export function blocked(s: State, player: number, pos: number): Block {
  const p = s.players[player], q = POSITIONS[pos]
  if (s.owner[pos] === player) return 'yours'
  if (p.cubes < 2) return 'cubes'
  if (!countryShape(p.hand, q.country, COST[q.title]).ok) return 'cards'
  if (!intrigueShape(p.intrigue, q.country, intrigueNeed(s, player, pos)).ok) return 'intrigue'
  return null
}
/** Choose cards sensibly: `keep` scores how much a player wants to hold on to each spare card. */
export function suggestPayment(s: State, player: number, pos: number, keep?: (c: Country) => number): Payment {
  const p = s.players[player], q = POSITIONS[pos], a = countryShape(p.hand, q.country, COST[q.title]), b = intrigueShape(p.intrigue, q.country, intrigueNeed(s, player, pos))
  const k = keep ?? (c => count(p.hand, c)) // default: spend from the shortest suit
  const others = p.hand.filter(c => c !== q.country).sort((x, y) => k(x) - k(y) || COUNTRIES.indexOf(x) - COUNTRIES.indexOf(y))
  const suited = p.intrigue.filter(i => suits(i, q.country)), rest = p.intrigue.filter(i => !suits(i, q.country))
  return { cards: [...Array<Country>(a.own).fill(q.country), ...others.slice(0, a.wild)], intrigue: [...suited.slice(0, b.own), ...rest.slice(0, b.wild)] }
}
/** True when the player has a real decision about which cards to pay with. */
export function paymentHasChoice(s: State, player: number, pos: number) {
  const p = s.players[player], q = POSITIONS[pos], a = countryShape(p.hand, q.country, COST[q.title]), b = intrigueShape(p.intrigue, q.country, intrigueNeed(s, player, pos))
  const others = p.hand.filter(c => c !== q.country), suited = p.intrigue.filter(i => suits(i, q.country)), rest = p.intrigue.filter(i => !suits(i, q.country))
  const varied = (x: unknown[], n: number) => n > 0 && x.length > n && new Set(x).size > 1
  return varied(others, a.wild) || varied(suited, b.own) || varied(rest, b.wild)
}
export function validPayment(s: State, player: number, pos: number, pay: Payment) {
  const p = s.players[player], q = POSITIONS[pos], a = countryShape(p.hand, q.country, COST[q.title]), b = intrigueShape(p.intrigue, q.country, intrigueNeed(s, player, pos))
  return a.ok && b.ok && holds(p.hand, pay.cards) && holds(p.intrigue, pay.intrigue)
    && count(pay.cards, q.country) === a.own && pay.cards.length === a.own + a.wild
    && pay.intrigue.filter(i => suits(i, q.country)).length === b.own && pay.intrigue.length === b.own + b.wild
}
const holds = <T,>(hand: readonly T[], sub: readonly T[]) => [...new Set(sub)].every(x => count(hand, x) >= count(sub, x))
const spend = <T,>(hand: T[], sub: readonly T[]) => { for (const x of sub) hand.splice(hand.lastIndexOf(x), 1) }

export function influence(s: State, c: Country) {
  const v = s.players.map(() => 0)
  for (const q of POSITIONS) { const o = s.owner[q.id]; if (q.country === c && o !== null) v[o] += q.influence }
  return v
}
/** Players with influence in c, best first; ties by highest title, then that title's city bonus. */
export function standings(s: State, c: Country) {
  const inf = influence(s, c), key = s.players.map(() => -1)
  for (const q of POSITIONS) { const o = s.owner[q.id]; if (q.country === c && o !== null) key[o] = Math.max(key[o], rank(q.title) * 100 + CITIES[q.city].bonus) }
  return inf.map((influence, player) => ({ player, influence })).filter(x => x.influence > 0).sort((a, b) => b.influence - a.influence || key[b.player] - key[a.player])
}
export const vp = (p: Player) => p.seals.reduce((n, x) => n + x.vp, 0)
export const presentIn = (s: State, player: number, city: number) => s.banished[city].includes(player) || POSITIONS.some(q => q.city === city && s.owner[q.id] === player)

export function titleRow(s: State, i: number): TitleRow {
  const counts = s.players.map(p => p.titles[i]), max = Math.max(...counts), top = max ? counts.flatMap((n, k) => (n === max ? [k] : [])) : [], full = TITLE_VP[TITLES[i]]
  return { title: TITLES[i], counts, winners: top.length <= 2 ? top : [], vp: top.length === 1 ? full : top.length === 2 ? full / 2 : 0 }
}

export function clone(s: State): State {
  return {
    ...s, drawn: { ...s.drawn }, deck: s.deck.slice(), discard: s.discard.slice(), display: s.display.slice(), intrigueDeck: s.intrigueDeck.slice(), intrigueDiscard: s.intrigueDiscard.slice(),
    players: s.players.map(p => ({ ...p, hand: p.hand.slice(), intrigue: p.intrigue.slice(), seals: p.seals.slice(), titles: p.titles.slice() })),
    owner: s.owner.slice(), banished: s.banished.map(b => b.slice()), cityBonus: s.cityBonus.slice(), noble: s.noble.slice(), results: s.results.slice(),
    countryBonus: { france: s.countryBonus.france.slice(), britain: s.countryBonus.britain.slice(), spain: s.countryBonus.spain.slice(), german: s.countryBonus.german.slice() },
  }
}

export function apply(prev: State, a: Action): { state: State; events: GameEvent[] } {
  const s = clone(prev), ev: GameEvent[] = [], me = s.turn, p = s.players[me]
  need(s.phase !== 'over', 'The game is over')
  switch (a.type) {
    case 'drawDisplay': case 'drawDeck': {
      need(drawOptions(s).country > 0, 'No country card to draw now')
      let card: Country
      if (a.type === 'drawDisplay') { const c = s.display[a.index]; need(c, 'That space is empty'); card = c; s.display[a.index] = null } else { need(s.deck.length, 'The draw pile is empty'); card = s.deck.pop()! }
      p.hand.push(card); s.drawn.country++
      ev.push({ type: 'draw', player: me, from: a.type === 'drawDeck' ? 'deck' : a.index, card })
      break
    }
    case 'drawIntrigue': {
      need(drawOptions(s).intrigue > 0, 'No intrigue card to draw now')
      if (!s.intrigueDeck.length) restock(s, ev)
      need(s.intrigueDeck.length, 'No intrigue cards left')
      const card = s.intrigueDeck.pop()!; p.intrigue.push(card); s.drawn.intrigue++
      ev.push({ type: 'drawIntrigue', player: me, card })
      if (!s.intrigueDeck.length) restock(s, ev)
      break
    }
    case 'occupy': {
      need(s.phase === 'play', 'Draw cards first')
      const q = POSITIONS[a.pos]; need(q, 'No such position')
      const why = blocked(s, me, a.pos); need(!why, `Position not available: ${why}`)
      need(validPayment(s, me, a.pos, a.pay), 'Those cards do not pay for this position')
      const victim = s.owner[a.pos]
      spend(p.hand, a.pay.cards); s.discard.push(...a.pay.cards); spend(p.intrigue, a.pay.intrigue); s.intrigueDiscard.push(...a.pay.intrigue)
      if (victim !== null) { s.banished[q.city].push(victim); ev.push({ type: 'banish', pos: a.pos, victim, by: me }) }
      s.owner[a.pos] = me; p.titles[rank(q.title)]++; p.cubes -= 2
      ev.push({ type: 'occupy', player: me, pos: a.pos, pay: a.pay, takeover: victim !== null })
      const give = (seal: Seal) => { p.seals.push(seal); ev.push({ type: 'bonus', player: me, seal }) }
      if (s.cityBonus[q.city]) { s.cityBonus[q.city] = false; give({ kind: 'city', vp: CITIES[q.city].bonus, city: q.city, country: q.country }) }
      if (s.countryBonus[q.country].length && !p.seals.some(x => x.kind === 'country' && x.country === q.country) && citiesOf(q.country).every(c => presentIn(s, me, c)))
        give({ kind: 'country', vp: s.countryBonus[q.country].shift()!, country: q.country })
      if (s.noble.length && !p.seals.some(x => x.kind === 'noble') && p.titles.every(n => n > 0)) give({ kind: 'noble', vp: s.noble.shift()! })
      break
    }
    case 'endTurn':
      need(s.phase === 'play', 'Finish drawing first')
      if (p.hand.length > COUNTRY_LIMIT || p.intrigue.length > INTRIGUE_LIMIT) s.phase = 'discard'
      else finishTurn(s, ev)
      break
    case 'discard': {
      need(s.phase === 'discard', 'Nothing to discard')
      need(holds(p.hand, a.cards) && holds(p.intrigue, a.intrigue), 'You do not hold those cards')
      need(a.cards.length === Math.max(0, p.hand.length - COUNTRY_LIMIT) && a.intrigue.length === Math.max(0, p.intrigue.length - INTRIGUE_LIMIT), 'Discard down to 12 country and 4 intrigue cards')
      spend(p.hand, a.cards); s.discard.push(...a.cards); spend(p.intrigue, a.intrigue); s.intrigueDiscard.push(...a.intrigue)
      ev.push({ type: 'discarded', player: me, count: a.cards.length + a.intrigue.length })
      finishTurn(s, ev)
      break
    }
  }
  if (s.phase === 'draw') { const o = drawOptions(s); if (!o.country && !o.intrigue) s.phase = 'play' }
  return { state: s, events: ev }
}

function restock(s: State, ev: GameEvent[]) {
  if (!s.intrigueDiscard.length) return
  s.intrigueDeck = shuffle(s, s.intrigueDiscard); s.intrigueDiscard = []; ev.push({ type: 'reshuffleIntrigue' })
}

function finishTurn(s: State, ev: GameEvent[]) {
  const n = s.players.length
  s.players[s.turn].turns++
  const refill = () => { for (let i = 0; i < 3 && s.deck.length; i++) if (!s.display[i]) { const card = s.deck.pop()!; s.display[i] = card; ev.push({ type: 'refill', index: i, card }) } }
  refill()
  let ended = false
  if (s.display.some(c => !c)) { // the display can no longer be refilled: the period ends
    s.deck = shuffle(s, s.discard); s.discard = []; refill()
    if (!s.finalRound) { if (s.period < 2) ended = true; else { s.finalRound = true; if (s.turn !== n - 1) ev.push({ type: 'finalRound' }) } }
  }
  if (ended) scorePeriod(s, ev)
  if (s.finalRound && s.turn === n - 1) { scorePeriod(s, ev); scoreTitles(s, ev); return }
  s.turn = (s.turn + 1) % n; s.phase = 'draw'; s.drawn = { country: 0, intrigue: 0 }
  ev.push({ type: 'turn', player: s.turn })
}

function scorePeriod(s: State, ev: GameEvent[]) {
  const rows = COUNTRIES.map((country): PeriodRow => {
    const st = standings(s, country), awards = st.slice(0, 2).map((x, i) => ({ player: x.player, vp: PERIOD_VP[country][i] }))
    for (const w of awards) s.players[w.player].seals.push({ kind: 'period', vp: w.vp, country, period: s.period })
    return { country, standings: st, awards }
  })
  s.results.push(rows); ev.push({ type: 'period', period: s.period, rows }); s.period++
}

function scoreTitles(s: State, ev: GameEvent[]) {
  s.titleResults = TITLES.map((title, i) => {
    const r = titleRow(s, i)
    for (const w of r.winners) s.players[w].seals.push({ kind: r.winners.length === 2 ? 'half' : 'title', vp: r.vp, title })
    return r
  })
  ev.push({ type: 'titles', rows: s.titleResults })
  // most points; ties go to the highest single marker; still tied, the win is shared
  const key = s.players.map(p => vp(p) * 100 + Math.max(0, ...p.seals.map(x => x.vp))), best = Math.max(...key)
  s.winners = key.flatMap((k, i) => (k === best ? [i] : [])); s.phase = 'over'
  ev.push({ type: 'over', winners: s.winners })
}
