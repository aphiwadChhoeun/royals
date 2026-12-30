import { CITIES, COST, COUNTRIES, COUNTRY_LIMIT, DECK, INTRIGUES, INTRIGUE_LIMIT, NOBLE_BONUS, PERIOD_VP, POSITIONS, TITLES, TITLE_VP, citiesOf, rank, type Country } from './data'
import { blocked, count, countryShape, drawOptions, intrigueNeed, intrigueShape, standings, suggestPayment, type Action, type Level, type State } from './engine'

/* The AI only reads public information and its own hand: never the deck order or rival hands. */

interface Style { noise: number; card: number; later: number; soft: number; rivals: number; plan: number; depth: number; width: number }
export const STYLE: Record<Level, Style> = {
  page: { noise: 5, card: .62, later: .42, soft: .35, rivals: 0, plan: 0, depth: 1, width: 1 },
  courtier: { noise: 1.6, card: .62, later: .42, soft: .35, rivals: .3, plan: .5, depth: 2, width: 3 },
  sovereign: { noise: 0, card: 1.2, later: .42, soft: .35, rivals: .4, plan: 1, depth: 3, width: 4 },
}
const CITY_SETS = Object.fromEntries(COUNTRIES.map(c => [c, citiesOf(c)])) as Record<Country, number[]>
const DECK_SIZE = 99

/** 0 at the start of the game, 1 at the end. */
function progress(s: State) {
  if (s.finalRound) return 1
  const cycle = s.deck.length + s.discard.length + 1
  return Math.min(1, (s.period + (1 - s.deck.length / cycle)) / 3)
}

/** Expected points for every player from what is on the board. */
function expected(s: State, t: number, st: Style): number[] {
  const n = s.players.length, e = s.players.map(() => 0), left = 3 - s.period
  const into = Math.min(1, Math.max(0, t * 3 - s.period)) // how far into the current period
  const wNow = left > 0 ? .55 + .45 * into : 0, wLater = Math.max(0, left - 1) * st.later
  for (const c of COUNTRIES) {
    const row = standings(s, c)
    for (let i = 0; i < row.length; i++) {
      const x = row[i]
      if (i < 2) { const lead = x.influence - (row[i + 1]?.influence ?? 0); e[x.player] += PERIOD_VP[c][i] * (wNow + wLater * (.75 + .25 * Math.min(1, lead / 3))) }
      e[x.player] += x.influence * st.soft * left * (1 - into * .5)
    }
    const b = s.countryBonus[c]
    if (b.length) for (let p = 0; p < n; p++) {
      if (s.players[p].seals.some(q => q.kind === 'country' && q.country === c)) continue
      let miss = 0; for (const k of CITY_SETS[c]) if (!s.banished[k].includes(p) && !POSITIONS.some(q => q.city === k && s.owner[q.id] === p)) miss++
      e[p] += b[0] * .5 ** miss * (1 - t * .6)
    }
  }
  for (let i = 0; i < TITLES.length; i++) {
    const v = TITLE_VP[TITLES[i]]; let max = 0, tot = 0
    for (const p of s.players) { max = Math.max(max, p.titles[i]); tot += p.titles[i] ** 2 }
    if (!max) continue
    let ties = 0; for (const p of s.players) if (p.titles[i] === max) ties++
    for (let p = 0; p < n; p++) {
      const k = s.players[p].titles[i], hard = k === max ? (ties === 1 ? v : ties === 2 ? v / 2 : 0) : 0, soft = v * k * k / (tot + 1.2)
      e[p] += hard * t + soft * (1 - t)
    }
  }
  if (s.noble.length) for (let p = 0; p < n; p++) if (!s.players[p].seals.some(q => q.kind === 'noble')) {
    let miss = 0; for (const k of s.players[p].titles) if (!k) miss++
    e[p] += (s.noble[0] ?? NOBLE_BONUS[2]) * .62 ** miss * (1 - t * .5)
  }
  return e
}

function worth(s: State, me: number, t: number, st: Style, base: number[]) {
  const e = expected(s, t, st), n = s.players.length; let v = e[me] - base[me]
  if (st.rivals) for (let o = 0; o < n; o++) if (o !== me) v -= (e[o] - base[o]) * (n === 2 ? st.rivals * 1.4 : st.rivals / (n - 1))
  return v
}

/** Board value of taking each position now (ignoring cards), or -1 for our own. */
function gains(s: State, me: number, t: number, st: Style): number[] {
  const base = expected(s, t, st), p = s.players[me]
  return POSITIONS.map(q => {
    const was = s.owner[q.id]; if (was === me) return -1
    s.owner[q.id] = me; p.titles[rank(q.title)]++; if (was !== null) s.banished[q.city].push(was)
    let v = worth(s, me, t, st, base) + (s.cityBonus[q.city] ? CITIES[q.city].bonus : 0)
    // completing a set pays the whole marker immediately
    if (was !== null) s.banished[q.city].pop()
    s.owner[q.id] = was; p.titles[rank(q.title)]--
    return v < 0 ? 0 : v
  })
}

/** Value of a hand: raw flexibility plus the best thing it is building toward. */
function handValue(s: State, me: number, hand: readonly Country[], intr: readonly number[], g: number[], t: number, st: Style) {
  const life = s.finalRound ? .02 : Math.min(1, (1 - t) * 6)
  let v = 0; for (const c of COUNTRIES) { const k = count(hand, c); v += st.card * k + .035 * k * k }
  if (hand.length > COUNTRY_LIMIT) v -= (hand.length - COUNTRY_LIMIT) * .95
  v += Math.min(intr.length, INTRIGUE_LIMIT) * 1.15 - Math.max(0, intr.length - 2) * .5
  if (st.plan) {
    let a = 0, b = 0
    for (const q of POSITIONS) {
      if (g[q.id] <= 0) continue
      const cost = COST[q.title], sh = countryShape(hand, q.country, cost), spare = hand.length - count(hand, q.country)
      const missing = Math.max(0, cost - sh.own - Math.floor(spare / 3)), need = intrigueNeed(s, me, q.id), si = intrigueShape(intr, q.country, need)
      const mi = si.ok ? 0 : Math.max(1, need - si.own - Math.floor((intr.length - si.own) / 2))
      const turns = Math.max(missing / 1.7, mi), x = (g[q.id] - (cost + need * 1.4) * st.card) * .74 ** turns * (s.finalRound && turns > 0 ? 0 : 1)
      if (x > a) { b = a; a = x } else if (x > b) b = x
    }
    v += st.plan * (a + b * .3)
  }
  return v * life
}

const jitter = (st: Style) => (st.noise ? (Math.random() - .5) * st.noise : 0)

function search(s: State, me: number, t: number, st: Style, depth: number): { v: number; act: Action | null } {
  const p = s.players[me], g = gains(s, me, t, st), stay = handValue(s, me, p.hand, p.intrigue, g, t, st)
  let best: { v: number; act: Action | null } = { v: stay, act: null }
  const cand = POSITIONS.filter(q => !blocked(s, me, q.id)).map(q => {
    const pay = suggestPayment(s, me, q.id, c => count(p.hand, c) + (st.plan ? Math.max(0, ...POSITIONS.map(r => (r.country === c && r.id !== q.id ? g[r.id] / COST[r.title] : 0))) * .4 : 0))
    return { q, pay, v: g[q.id] - (pay.cards.length + pay.intrigue.length * 1.4) * .7 + jitter(st) }
  }).sort((a, b) => b.v - a.v).slice(0, st.depth === 1 ? 3 : st.width + 1)
  for (const { q, pay } of cand) {
    // play it out on the live state, then restore
    const was = s.owner[q.id], hand = p.hand, intr = p.intrigue, bonus = s.cityBonus[q.city]
    p.hand = hand.slice(); p.intrigue = intr.slice()
    for (const c of pay.cards) p.hand.splice(p.hand.indexOf(c), 1)
    for (const i of pay.intrigue) p.intrigue.splice(p.intrigue.indexOf(i), 1)
    s.owner[q.id] = me; p.titles[rank(q.title)]++; s.cityBonus[q.city] = false; p.cubes -= 2; if (was !== null) s.banished[q.city].push(was)
    const v = g[q.id] + jitter(st) + (depth > 1 ? search(s, me, t, st, depth - 1).v : handValue(s, me, p.hand, p.intrigue, st.plan ? gains(s, me, t, st) : g, t, st))
    if (was !== null) s.banished[q.city].pop()
    s.owner[q.id] = was; p.titles[rank(q.title)]--; s.cityBonus[q.city] = bonus; p.cubes += 2; p.hand = hand; p.intrigue = intr
    if (v > best.v) best = { v, act: { type: 'occupy', pos: q.id, pay } }
  }
  return best
}

/** The next single action for the player whose turn it is. `s` is not modified. */
export function chooseAction(state: State, level: Level = state.players[state.turn].ai ?? 'courtier'): Action {
  const s = structuredClone(state), st = STYLE[level], me = s.turn, p = s.players[me], t = progress(s)
  if (s.phase === 'draw') {
    const o = drawOptions(s), g = gains(s, me, t, st), H = (h: Country[], i = p.intrigue) => handValue(s, me, h, i, g, t, st)
    const now = H(p.hand), add = Object.fromEntries(COUNTRIES.map(c => [c, H([...p.hand, c]) - now])) as Record<Country, number>
    const blind = COUNTRIES.reduce((n, c) => n + add[c] * DECK[c] / DECK_SIZE, 0) + .05 // unknown card, average suit
    if (o.intrigue) {
      const spy = INTRIGUES.reduce((n, _, i) => n + H(p.hand, [...p.intrigue, i]) - now, 0) / INTRIGUES.length
      const face = s.display.flatMap(c => (c ? [add[c]] : [])).concat(blind, blind).sort((a, b) => b - a)
      const two = face[o.country - 2] + face[Math.min(face.length - 1, o.country - 1)]
      if (p.intrigue.length < INTRIGUE_LIMIT && spy * (level === 'page' ? .8 : 1) + jitter(st) * .2 > two) return { type: 'drawIntrigue' }
    }
    let best = s.deck.length ? blind + jitter(st) * .1 : -99, act: Action = { type: 'drawDeck' }
    s.display.forEach((c, index) => { if (c && add[c] + jitter(st) * .1 > best) { best = add[c]; act = { type: 'drawDisplay', index } } })
    return act
  }
  if (s.phase === 'discard') {
    const g = gains(s, me, t, st), cards: Country[] = [], intrigue: number[] = [], hand = p.hand.slice(), intr = p.intrigue.slice()
    const drop = <T,>(from: T[], into: T[], val: (rest: T[]) => number) => { let bi = 0, bv = -1e9; new Set(from).forEach(x => { const i = from.indexOf(x), v = val(from.filter((_, k) => k !== i)); if (v > bv) { bv = v; bi = i } }); into.push(from.splice(bi, 1)[0]) }
    while (hand.length > COUNTRY_LIMIT) drop(hand, cards, h => handValue(s, me, h, intr, g, t, st))
    while (intr.length > INTRIGUE_LIMIT) drop(intr, intrigue, i => handValue(s, me, hand, i, g, t, st))
    return { type: 'discard', cards, intrigue }
  }
  return search(s, me, t, st, st.depth).act ?? { type: 'endTurn' }
}
