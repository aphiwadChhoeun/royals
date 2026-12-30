import { useState } from 'react'
import { TITLES } from '../game/data'
import type { Level } from '../game/engine'
import { Brush, Mask, Portrait, Token } from './bits'
import { act } from './store'
import { HOUSES } from './theme'

type Seat = 'human' | Level | 'none'
const OPTIONS: [Seat, string][] = [['human', 'Player'], ['page', 'Page'], ['courtier', 'Courtier'], ['sovereign', 'Sovereign'], ['none', 'Empty']]
export function TitleScreen() {
  const [seats, setSeats] = useState<Seat[]>(['human', 'none', 'none', 'courtier', 'courtier']), [saved] = useState(act.hasSave)
  const n = seats.filter(s => s !== 'none').length, humans = seats.filter(s => s === 'human').length, ok = n >= 2 && humans >= 1
  const start = () => act.start(seats.flatMap((s, color) => (s === 'none' ? [] : [{ name: s === 'human' && humans > 1 ? 'Player' : '', color, ai: s === 'human' ? null : s }])))
  return <main className="titlescreen">
    <div className="cast" aria-hidden="true">{[...TITLES].map((t, i) => <span key={t} style={{ animationDelay: `${1 + i * .09}s`, marginTop: Math.abs(3 - i) ** 1.7 * 9 }}><Portrait t={t} /></span>)}</div>
    <h1 className="logo"><Mask img="stroke1" color="#17161b" /><span>Royals</span></h1>
    <p className="tag">Seven titles, four crowns, and a great deal of intrigue</p>
    <section className="setup"><div className="sheet" /><h2>Who sits at the table?</h2>
      {seats.map((s, i) => <div key={i} className={`seat ${s === 'none' ? 'off' : ''}`}><Token color={i} size={42} /><b>{HOUSES[i].name}</b><div role="radiogroup" aria-label={`House ${HOUSES[i].name}`}>{OPTIONS.map(([v, l]) => <button key={v} role="radio" aria-checked={s === v} onClick={() => setSeats(seats.map((x, k) => (k === i ? v : x)))}>{s === v && <Mask img="stroke4" color="#17161b" />}<span>{l}</span></button>)}</div></div>)}
      <p className="hint">{!ok ? (humans ? 'Seat at least two houses.' : 'Seat at least one player.') : humans > 1 ? 'Players share this screen. Hands stay hidden between turns.' : 'Rivals, from gentle to ruthless: Page, Courtier, Sovereign.'}</p>
      <footer><Brush tone="red" disabled={!ok} onClick={start}>Begin</Brush>{saved && <Brush n={2} onClick={act.resume}>Continue</Brush>}<Brush tone="faint" n={3} onClick={() => act.modal('rules')}>How to play</Brush></footer></section>
  </main>
}
