import { memo, useState } from 'react'
import { CITIES, COST, COUNTRIES, COUNTRY_BONUS, COUNTRY_NAME, PERIOD_VP, PERIOD_YEARS, POSITIONS, TITLE_NAME, type Country } from '../game/data'
import { blocked, countryShape, intrigueNeed, intrigueShape, standings, type State } from '../game/engine'
import { Crest, Mask, Portrait, Seal, Token } from './bits'
import { act, myTurn, useUI } from './store'
import { CITY_AT, HOUSES, PIGMENT, PLATE_AT } from './theme'

const SLOTS = CITIES.map((_, i) => POSITIONS.filter(p => p.city === i))
export function Board({ g }: { g: State }) {
  const ui = useUI(), mine = myTurn(ui) && g.phase === 'play', [tip, setTip] = useState<number | null>(null)
  return <div className="board">
    {COUNTRIES.map(c => <Plate key={c} c={c} g={g} />)}
    {CITIES.map((ct, i) => {
      const s = SLOTS[i], st = s.map(p => (mine && !blocked(g, g.turn, p.id) ? (g.owner[p.id] === null ? 'can' : 'coup') : '')).join()
      return <City key={ct.id} i={i} owners={s.map(p => { const o = g.owner[p.id]; return o === null ? -1 : g.players[o].color }).join()} banished={g.banished[i].map(p => g.players[p].color).join()} bonus={g.cityBonus[i]} states={st} mine={mine} paying={ui.paying} dim={ui.focus && ui.hot !== ct.country} onTip={setTip} />
    })}
    {tip !== null && <Tip g={g} pos={tip} view={ui.view} />}
    <Periods g={g} />
  </div>
}
const City = memo(function City({ i, owners, banished, bonus, states, mine, paying, dim, onTip }: { i: number; owners: string; banished: string; bonus: boolean; states: string; mine: boolean; paying: number | null; dim: boolean; onTip: (p: number | null) => void }) {
  const c = CITIES[i], [x, y] = CITY_AT[c.id], own = owners.split(',').map(Number), st = states.split(','), ex = banished ? banished.split(',').map(Number) : []
  return <section className={`city ${c.capital ? 'capital' : ''} ${dim ? 'dim' : ''} n${c.slots.length}`} style={{ left: x, top: y }} data-city={i} aria-label={`${c.name}, ${COUNTRY_NAME[c.country]}`}>
    <Mask img="wash3" color="#f1e8d4" className="glow" />
    <Mask img={c.capital ? `city${4 + (i % 2)}` : `city${1 + (i % 3)}`} color="#1d1c22" className="sky" />
    <div className="slots">{SLOTS[i].map((p, k) => { const o = own[k]; return <button key={p.id} data-pos={p.id} className={`pos ${st[k]} ${o >= 0 ? 'held' : ''} ${paying === p.id ? 'open' : ''}`} style={o >= 0 ? { ['--own' as string]: HOUSES[o].ink } : undefined} aria-disabled={!st[k]} tabIndex={mine && st[k] ? 0 : -1}
      aria-label={`${TITLE_NAME[p.title]} of ${c.name}, ${COST[p.title]} cards, ${p.influence} influence${o >= 0 ? `, held by House ${HOUSES[o].name}` : ', vacant'}`}
      onClick={() => act.claim(p.id)} onPointerEnter={() => { onTip(p.id); act.hot(c.country) }} onPointerLeave={() => { onTip(null); act.hot(null) }} onFocus={() => onTip(p.id)} onBlur={() => onTip(null)}>
      <Mask img={`enso${1 + p.id % 3}`} className="ring" /><Portrait t={p.title} />
      <span className="cost">{COST[p.title]}</span><span className="infl">{p.influence}</span>
      {o >= 0 && <Token key={`${o}-${ex.length}`} color={o} size={34} className="stamp" />}
    </button> })}</div>
    <h3><Mask img={`stroke${1 + i % 4}`} color={PIGMENT[c.country]} /><span>{c.name}</span></h3>
    <span className="cbonus">{bonus ? <Seal kind="city" vp={c.bonus} country={c.country} size={36} /> : null}</span>
    {ex.length > 0 && <span className="exiles" title="Ousted cubes: they still count for the country bonus">{ex.map((e, k) => <Token key={k} color={e} size={17} />)}</span>}
  </section>
})
const Plate = ({ c, g }: { c: Country; g: State }) => {
  const [x, y] = PLATE_AT[c], st = standings(g, c), now = Math.min(g.period, 2), all = COUNTRY_BONUS[c]
  return <section className="plate" style={{ left: x, top: y }} data-plate={c} onPointerEnter={() => act.hot(c, true)} onPointerLeave={() => act.hot(null)}>
    <Crest c={c} size={54} /><div><h2 style={{ color: PIGMENT[c] }}>{COUNTRY_NAME[c]}</h2>
      <div className="race" aria-label="Influence standings">{st.length ? st.slice(0, 5).map((s, i) => <span key={s.player} className={i < 2 ? 'top' : ''} title={i < 2 ? `Scores ${PERIOD_VP[c][i]} in ${PERIOD_YEARS[now]}` : ''}><Token color={g.players[s.player].color} size={19} /><b>{s.influence}</b></span>) : <i>no influence yet</i>}</div></div>
    <div className="shields" title="Country bonus: a cube in every city">{all.map(v => <Seal key={v} kind="country" vp={v} country={c} size={28} dim={!g.countryBonus[c].includes(v)} />)}</div>
  </section>
}
function Tip({ g, pos, view }: { g: State; pos: number; view: number }) {
  const p = POSITIONS[pos], c = CITIES[p.city], [x, y] = CITY_AT[c.id], me = g.players[view], own = g.owner[pos], sh = countryShape(me.hand, p.country, COST[p.title]), nI = intrigueNeed(g, view, pos), si = intrigueShape(me.intrigue, p.country, nI), left = x > 1100
  return <aside className={`tip ${left ? 'l' : ''}`} style={{ left: left ? x - 104 : x + 104, top: Math.max(8, Math.min(y - 60, 700)) }}>
    <h4>{TITLE_NAME[p.title]} of {c.name}</h4>
    {own === view ? <p>Yours. {p.influence} influence in {COUNTRY_NAME[p.country]} at each scoring.</p> : <>
      <p>{own === null ? 'Vacant.' : <>Held by House {HOUSES[g.players[own].color].name}. Ousting takes {nI} intrigue card{nI > 1 ? 's' : ''}.</>} {p.influence} influence in {COUNTRY_NAME[p.country]}.</p>
      <p className={sh.ok ? 'ok' : 'bad'}>{COST[p.title]} {COUNTRY_NAME[p.country]} card{COST[p.title] > 1 ? 's' : ''}: you have {sh.own}{sh.wild ? `, plus ${sh.wild} others as wild${sh.ok ? '' : ` (short of that)`}` : ''}</p>
      {nI > 0 && <p className={si.ok ? 'ok' : 'bad'}>{nI} intrigue: you have {si.own}{si.wild ? `, plus ${si.wild} as wild${si.ok ? '' : ' (short of that)'}` : ''}</p>}
      {g.cityBonus[p.city] && <p>First in {c.name}: +{c.bonus} points</p>}</>}
  </aside>
}
const Periods = ({ g }: { g: State }) => {
  const total = g.deck.length + g.discard.length + 1
  return <section className="periods" aria-label="Period scoring"><div className="sheet" />
    <table><thead><tr><th />{PERIOD_YEARS.map((y, i) => <th key={y} className={i === g.period ? 'now' : i < g.period ? 'done' : ''}>{i === g.period && <Mask img="enso2" color="#a8322a" />}<span>{y}</span></th>)}</tr></thead>
      <tbody>{COUNTRIES.map((c, r) => <tr key={c}><th><Crest c={c} size={30} /></th>{PERIOD_YEARS.map((y, i) => <td key={y}>{PERIOD_VP[c].map((v, k) => { const a = g.results[i]?.[r].awards[k]; return g.results[i] ? (a ? <Token key={k} color={g.players[a.player].color} size={31} /> : <span key={k} className="void" />) : <Seal key={k} kind="period" vp={v} country={c} size={31} /> })}</td>)}</tr>)}</tbody></table>
    <div className="sand" title="Cards left before this period is scored"><i style={{ transform: `scaleX(${g.finalRound ? 0 : g.deck.length / Math.max(total, g.deck.length)})` }} /><span>{g.finalRound ? 'Final round' : `${g.deck.length} cards until scoring`}</span></div>
  </section>
}
