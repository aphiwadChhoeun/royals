import { COST, TITLES, TITLE_NAME, TITLE_VP, NOBLE_BONUS } from '../game/data'
import { titleRow, vp, type State } from '../game/engine'
import { Mask, Portrait, Seal, Token } from './bits'
import { act, useUI } from './store'
import { HOUSES } from './theme'

export const Titles = ({ g }: { g: State }) => <aside className="titles" aria-label="Title scoring">
  <div className="sheet" /><header><h2>Titles</h2><p>most cubes at the end</p></header>
  {[...TITLES].reverse().map(t => { const r = titleRow(g, TITLES.indexOf(t)); return <div className="trow" key={t} data-title={t}>
    <span className="tp" title={`${COST[t]} card${COST[t] > 1 ? "s" : ""} to claim`}><Portrait t={t} /><span className="cost">{COST[t]}</span></span><div><h4>{TITLE_NAME[t]}</h4>
      <div className="cubes">{r.counts.map((n, i) => n > 0 && <span key={i} className={r.winners.includes(i) ? 'lead' : ''}><Token color={g.players[i].color} size={19} /><b key={n}>{n}</b></span>)}</div></div>
    <Seal kind="title" vp={TITLE_VP[t]} size={34} /></div> })}
  <footer title="Noble House bonus: a cube on all seven titles"><span>All seven</span>{(g.players.length === 2 ? [8] : NOBLE_BONUS).map(v => <Seal key={v} kind="noble" vp={v} size={34} dim={!g.noble.includes(v)} />)}</footer>
</aside>

const LEVEL = { page: 'Page', courtier: 'Courtier', sovereign: 'Sovereign' }
export function Players({ g }: { g: State }) {
  const ui = useUI(), over = g.phase === 'over'
  return <aside className={`players p${g.players.length}`}>
    {g.players.map((p, i) => { const h = HOUSES[p.color], me = i === ui.view && !ui.curtain, open = me || over; return <section key={i} data-panel={i} className={`panel ${i === g.turn && !over ? 'active' : ''}`} aria-current={i === g.turn}>
      <div className="sheet" />{i === g.turn && !over && <Mask img="stroke2" color={p.color === 1 ? '#b9b2a2' : h.ink} className="turnmark" />}
      <Token color={p.color} size={50} />
      <div className="who"><h3>{h.name}</h3><small>{p.ai ? LEVEL[p.ai] : p.name || 'You'}{p.ai && i === g.turn && !over ? <em className="think"> plotting</em> : null}</small></div>
      <div className="score">{open ? <><b key={vp(p)}>{vp(p)}</b><small>points</small></> : <><b>{p.seals.length}</b><small>sealed</small></>}</div>
      <div className="counts"><span title="Country cards"><i className="mini c" />{p.hand.length}</span><span title="Intrigue cards"><i className="mini i" />{p.intrigue.length}</span><span title="Titles held on the board"><i className="mini t" />{g.owner.filter(o => o === i).length}</span></div>
      <div className="seals">{p.seals.slice(-9).map((s, k) => (open ? <Seal key={p.seals.length - k} kind={s.kind} vp={s.vp} country={s.country} size={23} /> : <span key={k} className="hidden"><Mask img="seal-round" color="#4a4038" /></span>))}</div>
    </section> })}
  </aside>
}
export function TopBar() {
  const ui = useUI()
  return <nav className="topbar">
    <button onClick={() => act.speed(ui.speed === 1 ? 2.2 : ui.speed > 2 ? .6 : 1)} title="Rival speed">{ui.speed === 1 ? 'Steady' : ui.speed > 1 ? 'Swift' : 'Slow'}</button>
    <button onClick={() => act.sound(!ui.sound)} aria-pressed={ui.sound}>{ui.sound ? 'Sound on' : 'Muted'}</button>
    <button onClick={() => act.modal('log')}>Chronicle</button><button onClick={() => act.modal('rules')}>Rules</button><button onClick={() => act.modal('menu')}>Leave</button>
  </nav>
}
