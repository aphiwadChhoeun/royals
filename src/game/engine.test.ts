import { describe, expect, it } from 'vitest'
import { chooseAction } from './ai'
import { CITIES, COST, COUNTRIES, DECK, INTRIGUES, POSITIONS, REMOVED, TITLES, citiesOf, rank, type Country } from './data'
import { apply, blocked, drawOptions, influence, newGame, paymentHasChoice, standings, suggestPayment, titleRow, validPayment, vp, type Action, type State } from './engine'

const setup = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: i, ai: null }))
const P = (city: string, title: string) => POSITIONS.find(p => CITIES[p.city].id === city && p.title === title)!.id
const I = (a: Country, b: Country) => INTRIGUES.findIndex(x => x.includes(a) && x.includes(b))
const cards = (o: Partial<Record<Country, number>>) => Object.entries(o).flatMap(([c, n]) => Array<Country>(n!).fill(c as Country))
const ready = (n = 3, seed = 1) => { const s = newGame(setup(n), seed); s.phase = 'play'; s.players.forEach(p => (p.turns = 1)); return s }
const run = (s: State, ...a: Action[]) => a.reduce((x, y) => apply(x, y).state, s)
const take = (s: State, pos: number) => apply(s, { type: 'occupy', pos, pay: suggestPayment(s, s.turn, pos) })

describe('board data', () => {
  it('matches the component list', () => {
    expect(COUNTRIES.map(c => citiesOf(c).length)).toEqual([5, 3, 4, 4])
    expect(POSITIONS).toHaveLength(30)
    expect(TITLES.map(t => COST[t])).toEqual([1, 2, 3, 4, 5, 6, 8])
    expect(COUNTRIES.reduce((n, c) => n + DECK[c], 0)).toBe(99)
    for (const c of COUNTRIES) expect(new Set(citiesOf(c).map(i => CITIES[i].bonus)).size).toBe(citiesOf(c).length) // tie-break always resolves
  })
})
describe('setup', () => {
  it.each([[2, 65], [3, 69], [4, 79], [5, 99]])('%i players use %i country cards', (n, total) => {
    const s = newGame(setup(n)); expect(s.deck.length + s.display.length).toBe(total)
    for (const c of COUNTRIES) expect([...s.deck, ...s.display].filter(x => x === c)).toHaveLength(DECK[c] - REMOVED[n][c])
    expect(s.players[0].cubes).toBe(n === 2 ? 46 : 36); expect(s.noble).toEqual(n === 2 ? [8] : [16, 12, 8]); expect(s.intrigueDeck).toHaveLength(24)
  })
  it.each([[2, [2, 3]], [3, [1, 2, 3]], [4, [1, 1, 2, 3]], [5, [1, 1, 2, 2, 3]]])('first-turn draws for %i', (n, d) => {
    let s = newGame(setup(n))
    for (const k of d) { expect(drawOptions(s)).toEqual({ country: k, intrigue: 0 }); for (let i = 0; i < k; i++) s = run(s, { type: 'drawDeck' }); expect(s.phase).toBe('play'); s = run(s, { type: 'endTurn' }) }
    expect(drawOptions(s)).toEqual({ country: 3, intrigue: 1 })
  })
})
describe('drawing', () => {
  const at = () => { const s = newGame(setup(3), 3); s.players.forEach(p => (p.turns = 1)); return s }
  it('3 country, or 1 country and 1 intrigue in either order', () => {
    expect(run(at(), { type: 'drawDeck' }, { type: 'drawDisplay', index: 1 }, { type: 'drawDeck' }).phase).toBe('play')
    expect(run(at(), { type: 'drawDeck' }, { type: 'drawIntrigue' }).phase).toBe('play')
    expect(run(at(), { type: 'drawIntrigue' }, { type: 'drawDeck' }).phase).toBe('play')
    expect(() => run(at(), { type: 'drawDeck' }, { type: 'drawDeck' }, { type: 'drawIntrigue' })).toThrow()
    expect(() => run(at(), { type: 'drawIntrigue' }, { type: 'drawIntrigue' })).toThrow()
  })
  it('is mandatory, and the display refills only after the turn', () => {
    expect(() => run(at(), { type: 'endTurn' })).toThrow()
    const s = run(at(), { type: 'drawDisplay', index: 0 }); expect(s.display[0]).toBeNull(); expect(() => run(s, { type: 'drawDisplay', index: 0 })).toThrow()
    expect(run(s, { type: 'drawDeck' }, { type: 'drawDeck' }, { type: 'endTurn' }).display.every(Boolean)).toBe(true)
  })
  it('recycles the intrigue discard pile', () => {
    const s = at(); s.intrigueDeck = [0]; s.intrigueDiscard = [1, 2, 3]; const r = run(s, { type: 'drawIntrigue' })
    expect(r.intrigueDeck.slice().sort()).toEqual([1, 2, 3]); expect(r.intrigueDiscard).toEqual([])
  })
})
describe('occupying', () => {
  it('costs the title price, two cubes, and awards the city bonus once', () => {
    const s = ready(); s.players[0].hand = cards({ france: 2 })
    const { state } = take(s, P('avignon', 'baron')), p = state.players[0]
    expect(p.hand).toEqual([]); expect(p.cubes).toBe(34); expect(p.titles[1]).toBe(1); expect(p.seals).toMatchObject([{ kind: 'city', vp: 2 }]); expect(state.discard).toHaveLength(2)
    state.players[0].hand = cards({ german: 3 }); const b = take(take(state, P('berlin', 'marshal')).state, P('berlin', 'baron')).state
    expect(b.players[0].seals.filter(x => x.kind === 'city')).toHaveLength(2)
  })
  it('wild cards: three of anything else per missing card, own suit first', () => {
    const s = ready(); s.players[0].hand = cards({ france: 1, spain: 2, britain: 1 }); const pos = P('avignon', 'baron')
    expect(blocked(s, 0, pos)).toBeNull(); expect(suggestPayment(s, 0, pos).cards).toHaveLength(4); expect(paymentHasChoice(s, 0, pos)).toBe(false)
    s.players[0].hand = cards({ france: 1, spain: 2 }); expect(blocked(s, 0, pos)).toBe('cards')
    s.players[0].hand = cards({ france: 2, spain: 6 }); expect(validPayment(s, 0, pos, { cards: cards({ spain: 6 }), intrigue: [] })).toBe(false)
  })
  it('takeover needs one intrigue card, the king two, wilds two for one', () => {
    const s = ready(); s.owner[P('paris', 'king')] = 1; s.owner[P('paris', 'princess')] = 1; s.cityBonus[P('paris', 'king') && POSITIONS[P('paris', 'king')].city] = false
    const p = s.players[0]; p.hand = cards({ france: 8 }); p.intrigue = [I('france', 'spain')]
    expect(blocked(s, 0, P('paris', 'princess'))).toBeNull(); expect(blocked(s, 0, P('paris', 'king'))).toBe('intrigue')
    p.intrigue = [I('france', 'spain'), I('german', 'spain'), I('german', 'britain')]; expect(blocked(s, 0, P('paris', 'king'))).toBeNull()
    p.intrigue = [I('german', 'spain')]; expect(blocked(s, 0, P('paris', 'princess'))).toBe('intrigue')
    p.intrigue = [4, 4]; s.players[1].titles[5] = 1; const r = take(s, P('paris', 'princess')).state
    expect(r.owner[P('paris', 'princess')]).toBe(0); expect(r.banished[POSITIONS[P('paris', 'king')].city]).toEqual([1]); expect(r.players[1].titles[5]).toBe(1); expect(r.intrigueDiscard).toEqual([4, 4]); expect(r.players[0].seals).toEqual([])
    expect(blocked(r, 0, P('paris', 'princess'))).toBe('yours')
  })
})
describe('bonuses', () => {
  it('country bonus counts banished cubes, highest first, once per player', () => {
    const s = ready(2); const [e, d, l] = citiesOf('britain'); s.banished[e] = [0, 1]; s.banished[d] = [0, 1]; s.cityBonus[l] = false
    s.players[0].hand = cards({ britain: 5 }); let r = take(s, P('london', 'cardinal')).state
    expect(r.players[0].seals).toMatchObject([{ kind: 'country', vp: 5 }])
    r.players[0].hand = cards({ britain: 8 }); r = take(r, P('london', 'king')).state; expect(r.players[0].seals).toHaveLength(1)
    r.turn = 1; r.phase = 'play'; r.players[1].hand = cards({ britain: 8 }); r.players[1].intrigue = [1, 1]; expect(take(r, P('london', 'king')).state.players[1].seals).toMatchObject([{ vp: 3 }])
  })
  it('noble house bonus for a cube on all seven titles', () => {
    const s = ready(3); s.players[0].titles = [0, 1, 1, 1, 1, 1, 1]; s.players[0].hand = cards({ german: 1 }); s.cityBonus.fill(false)
    const r = take(s, P('berlin', 'marshal')).state; expect(r.players[0].seals).toMatchObject([{ kind: 'noble', vp: 16 }]); expect(r.noble).toEqual([12, 8])
  })
})
describe('end of turn, periods and scoring', () => {
  it('enforces the hand limit', () => {
    const s = ready(); s.players[0].hand = cards({ france: 14 }); s.players[0].intrigue = [0, 1, 2, 3, 4]
    const r = run(s, { type: 'endTurn' }); expect(r.phase).toBe('discard')
    expect(() => run(r, { type: 'discard', cards: cards({ france: 1 }), intrigue: [0] })).toThrow()
    const q = run(r, { type: 'discard', cards: cards({ france: 2 }), intrigue: [0] }); expect(q.players[0].hand).toHaveLength(12); expect(q.turn).toBe(1)
  })
  it('a period ends only when the display cannot be filled', () => {
    const s = ready(); s.deck = cards({ spain: 1 }); s.display = [null, 'france', 'france']; s.discard = cards({ german: 9 })
    const a = run(s, { type: 'endTurn' }); expect(a.period).toBe(0); expect(a.deck).toHaveLength(0)
    const t = ready(); t.deck = []; t.display = [null, 'france', 'france']; t.discard = cards({ german: 9 }); t.owner[P('paris', 'king')] = 0; t.owner[P('paris', 'princess')] = 2
    const b = run(t, { type: 'endTurn' }); expect(b.period).toBe(1); expect(b.turn).toBe(1); expect(b.deck).toHaveLength(8)
    expect(b.players[0].seals).toMatchObject([{ kind: 'period', vp: 10 }]); expect(b.players[2].seals).toMatchObject([{ vp: 4 }])
  })
  it('breaks influence ties by title, then by city bonus', () => {
    const s = ready(); s.owner[P('dijon', 'princess')] = 0; s.owner[P('rennes', 'cardinal')] = 1
    expect(standings(s, 'france').map(x => x.player)).toEqual([0, 1])
    const t = ready(); t.owner[P('dijon', 'princess')] = 0; t.owner[P('paris', 'princess')] = 1
    expect(standings(t, 'france').map(x => x.player)).toEqual([1, 0]); expect(influence(t, 'france')).toEqual([2, 2, 0])
  })
  it('third period finishes the round, then scores period and titles', () => {
    const s = ready(); s.period = 2; s.deck = []; s.display = [null, 'france', 'france']; s.discard = cards({ german: 30 }); s.players[1].titles[6] = 2
    let r = run(s, { type: 'endTurn' }); expect(r.finalRound).toBe(true); expect(r.period).toBe(2)
    for (let i = 0; i < 2; i++) { expect(r.phase).toBe('draw'); r = run(r, { type: 'drawDeck' }, { type: 'drawDeck' }, { type: 'drawDeck' }, { type: 'endTurn' }) }
    expect(r.phase).toBe('over'); expect(r.period).toBe(3); expect(vp(r.players[1])).toBe(16); expect(r.winners).toEqual([1])
  })
  it('title scoring: sole leader, two-way split, three-way void', () => {
    const s = ready(); const set = (...n: number[]) => { s.players.forEach((p, i) => (p.titles[4] = n[i])); const r = titleRow(s, 4); return [r.winners, r.vp] }
    expect(set(2, 1, 0)).toEqual([[0], 12]); expect(set(2, 2, 1)).toEqual([[0, 1], 6]); expect(set(1, 1, 1)).toEqual([[], 0]); expect(set(0, 0, 0)).toEqual([[], 0])
  })
})
describe('full games', () => {
  it.each([2, 3, 4, 5])('%i AI players: legal play, conserved components, equal turns', n => {
    for (let g = 0; g < 4; g++) {
      let s = newGame(setup(n).map((p, i) => ({ ...p, ai: (['courtier', 'page', 'sovereign'] as const)[(i + g) % 3] })), g * 7 + n), k = 0
      const total = s.deck.length + 3
      while (s.phase !== 'over') {
        const before = JSON.stringify(s), a = chooseAction(s); expect(JSON.stringify(s)).toBe(before)
        s = apply(s, a).state; if (++k > 9000) throw Error('stuck')
        expect(s.deck.length + s.discard.length + s.display.filter(Boolean).length + s.players.reduce((x, p) => x + p.hand.length, 0)).toBe(total)
        expect(s.intrigueDeck.length + s.intrigueDiscard.length + s.players.reduce((x, p) => x + p.intrigue.length, 0)).toBe(24)
        const cubes = s.owner.filter(o => o !== null).length + s.banished.flat().length; expect(s.players.reduce((x, p) => x + p.titles.reduce((a, b) => a + b, 0), 0)).toBe(cubes)
        expect(s.players.every(p => p.cubes >= 0)).toBe(true)
      }
      expect(new Set(s.players.map(p => p.turns)).size).toBe(1); expect(s.results).toHaveLength(3)
    }
  }, 60000)
  it('replays identically from the same seed', () => { const a = newGame(setup(4), 42), b = newGame(setup(4), 42); expect(a).toEqual(b); expect(rank('king')).toBe(6) })
})
