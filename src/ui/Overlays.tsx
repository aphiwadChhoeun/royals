import { useEffect, useState, type ReactNode } from 'react'
import { COST, COUNTRY_NAME, PERIOD_YEARS, TITLES, TITLE_NAME, TITLE_VP } from '../game/data'
import { vp, type PeriodRow, type SealKind, type State, type TitleRow } from '../game/engine'
import { sfx } from '../audio'
import { Brush, Crest, Mask, Portrait, Seal, Token } from './bits'
import { act, useUI, type Ceremony } from './store'
import { HOUSES } from './theme'

/** Reveals `n` steps one by one; any click shows the rest. */
function useSteps(n: number, ms: number) {
  const [k, setK] = useState(0), calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => { if (calm) { setK(n); return } if (k >= n) return; const t = setTimeout(() => { setK(k + 1); sfx.stamp() }, k ? ms : 700); return () => clearTimeout(t) }, [k, n, ms, calm])
  return [k, () => setK(n)] as const
}
const name = (g: State, i: number) => HOUSES[g.players[i].color].name
export function CeremonyView({ g, c }: { g: State; c: Ceremony }) {
  return <div className="veil ceremony">{c.kind === 'period' ? <PeriodScene key={c.period} g={g} rows={c.rows} period={c.period} /> : c.kind === 'titles' ? <TitleScene g={g} rows={c.rows} /> : <Final g={g} />}</div>
}
function PeriodScene({ g, rows, period }: { g: State; rows: PeriodRow[]; period: number }) {
  const [k, all] = useSteps(rows.length, 620), max = Math.max(1, ...rows.flatMap(r => r.standings.map(s => s.influence)))
  return <div className="scroll" onClick={all}><header><small>Period {period + 1} of 3</small><h1>{PERIOD_YEARS[period]}</h1><p>The two houses with the most influence in each country take its seals.</p></header>
    <div className="prow">{rows.map((r, i) => <section key={r.country} className={i < k ? 'shown' : ''}><Crest c={r.country} size={82} /><h2>{COUNTRY_NAME[r.country]}</h2>
      <ol>{r.standings.length ? r.standings.map((s, j) => <li key={s.player}><Token color={g.players[s.player].color} size={32} /><span className="bar"><Mask img={`stroke${1 + j % 4}`} color={g.players[s.player].color === 1 ? '#a9a294' : HOUSES[g.players[s.player].color].ink} style={{ width: `${18 + 82 * s.influence / max}%` }} /><b>{s.influence}</b></span>{r.awards[j] ? <Seal kind="period" vp={r.awards[j].vp} country={r.country} size={42} className="slam" /> : <span className="noseal" />}</li>) : <li className="nobody">No one holds influence here</li>}</ol></section>)}</div>
    <footer><Brush onClick={act.next} disabled={k < rows.length}>{period < 2 ? 'Play on' : 'Score the titles'}</Brush></footer></div>
}
function TitleScene({ g, rows }: { g: State; rows: TitleRow[] }) {
  const [k, all] = useSteps(rows.length, 480)
  return <div className="scroll" onClick={all}><header><small>End of the game</small><h1>The seven titles</h1><p>The house that held each title most often takes it. Two tied houses split it; more than two and no one does.</p></header>
    <div className="trow7">{rows.map((r, i) => <section key={r.title} className={i < k ? 'shown' : ''}><Portrait t={r.title} /><h3>{TITLE_NAME[r.title]}</h3><div className="tcounts">{r.counts.map((n, p) => n > 0 && <span key={p} className={r.winners.includes(p) ? 'lead' : ''}><Token color={g.players[p].color} size={24} />{n}</span>)}</div>
      <div className="taward">{r.winners.length ? r.winners.map(w => <span key={w}><Seal kind="title" vp={r.vp} size={50} className="slam" /><small>{name(g, w)}</small></span>) : <em>Not awarded</em>}</div></section>)}</div>
    <footer><Brush onClick={act.next} disabled={k < rows.length}>Final tally</Brush></footer></div>
}
const KINDS: [string, SealKind[]][] = [['Cities', ['city']], ['Countries', ['country']], ['Noble House', ['noble']], ['Periods', ['period']], ['Titles', ['title', 'half']]]
function Final({ g }: { g: State }) {
  const order = g.players.map((_, i) => i).sort((a, b) => +g.winners.includes(b) - +g.winners.includes(a) || vp(g.players[b]) - vp(g.players[a])), w = g.winners
  return <div className="scroll final"><header><small>1714</small><h1>{w.length > 1 ? `Houses ${w.map(i => name(g, i)).join(' and ')} share the crown` : `House ${name(g, w[0])} rules Europe`}</h1></header>
    <div className="podium"><Mask img="enso1" color="#1c1b20" className="halo" /><Portrait t="king" /><Token color={g.players[w[0]].color} size={92} /></div>
    <table><thead><tr><th />{KINDS.map(([n]) => <th key={n}>{n}</th>)}<th>Total</th></tr></thead><tbody>{order.map((i, r) => <tr key={i} className={w.includes(i) ? 'win' : ''} style={{ animationDelay: `${.25 + r * .12}s` }}><th><Token color={g.players[i].color} size={32} />{name(g, i)}<small>{g.players[i].ai ?? 'you'}</small></th>{KINDS.map(([n, ks]) => <td key={n}>{g.players[i].seals.reduce((a, s) => a + (ks.includes(s.kind) ? s.vp : 0), 0)}</td>)}<td><b>{vp(g.players[i])}</b></td></tr>)}</tbody></table>
    <footer><Brush onClick={act.quit}>New game</Brush><Brush tone="faint" n={3} onClick={act.next}>See the board</Brush></footer></div>
}
export function Curtain({ g }: { g: State }) {
  const p = g.players[g.turn], h = HOUSES[p.color]
  return <div className="veil curtain"><div className="scroll small"><Token color={p.color} size={120} /><h1>House {h.name}</h1><p>Pass the screen. This hand stays hidden until you are ready.</p><footer><Brush onClick={act.lift}>I'm ready</Brush></footer></div></div>
}
const Sheet = ({ children, title, wide }: { children: ReactNode; title: string; wide?: boolean }) => <div className="veil" onClick={e => e.target === e.currentTarget && act.modal(null)}><div className={`scroll sheetm ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><header><h1>{title}</h1></header>{children}<footer><Brush onClick={() => act.modal(null)}>Close</Brush></footer></div></div>
export function Modals({ g }: { g: State | null }) {
  const ui = useUI()
  if (ui.modal === 'rules') return <Rules />
  if (ui.modal === 'log' && g) return <Sheet title="Chronicle"><ol className="log">{ui.log.length ? [...ui.log].reverse().map(l => <li key={l.id}>{l.player >= 0 ? <><Token color={g.players[l.player].color} size={24} /><b>{name(g, l.player)}</b> {l.text}</> : <i>{l.text}</i>}</li>) : <li><i>Nothing has happened yet.</i></li>}</ol></Sheet>
  if (ui.modal === 'menu') return <div className="veil"><div className="scroll small"><h1>Leave the table?</h1><p>The game is saved after every move. You can continue it from the title screen.</p><footer><Brush onClick={act.quit}>Leave</Brush><Brush tone="faint" n={3} onClick={() => act.modal(null)}>Keep playing</Brush></footer></div></div>
  return null
}
const Rules = () => <Sheet title="How to play" wide><div className="rules">
  <section><h2>On your turn</h2><p><b>1. Draw.</b> Take 3 country cards, or 1 country card and 1 intrigue card. Country cards come from the display or the hidden pile. Your first turn is a smaller draw of country cards only.</p><p><b>2. Play, if you wish.</b> Claim as many positions as you can pay for, in any order.</p><p><b>3. End.</b> Discard down to 12 country and 4 intrigue cards. The display refills.</p></section>
  <section><h2>Claiming a position</h2><p>Pay the number on the left of the portrait in cards of that country. Any 3 other cards stand in for 1 you are missing.</p><p>If a rival holds it, also pay 1 intrigue card showing that country (2 for a King). Any 2 other intrigue cards stand in for 1. The ousted cube stays beside the city.</p><div className="costs">{TITLES.map(t => <span key={t}><Portrait t={t} /><b>{TITLE_NAME[t]}</b><small>{COST[t]} card{COST[t] > 1 ? 's' : ''}, {TITLE_VP[t]} pts</small></span>)}</div></section>
  <section><h2>Instant bonuses</h2><p><b>City:</b> be the first to claim any position there.</p><p><b>Country:</b> have a cube in every city of a country. Ousted cubes count. The first house takes the higher seal, the second the lower.</p><p><b>Noble House:</b> have claimed all seven titles at least once.</p></section>
  <section><h2>Scoring</h2><p><b>Three periods.</b> A period ends when the display can't be refilled. In each country the most influence takes the higher seal and second most the lower. Ties go to the higher title, then to the city with the higher bonus.</p><p><b>Titles.</b> At the end, whoever claimed each title most often takes its points, even if they were later ousted. Two tied houses split them; three or more get nothing.</p><p>Most points wins. Rivals' points stay sealed until the end.</p></section>
  <section><h2>Keys</h2><p><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> take from the display, <kbd>4</kbd> hidden pile, <kbd>5</kbd> intrigue, <kbd>E</kbd> confirm or end turn, <kbd>Z</kbd> undo a claim, <kbd>Esc</kbd> cancel</p></section>
</div></Sheet>
