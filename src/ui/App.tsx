import { useEffect, useRef, useState } from 'react'
import { Fx } from '../gfx/fx'
import { InkStage, layout } from '../gfx/ink'
import { Board } from './Board'
import { Actions, Hand, Market } from './Hand'
import { makeDirector } from './juice'
import { CeremonyView, Curtain, Modals } from './Overlays'
import { Players, Titles, TopBar } from './Side'
import { direct, useUI } from './store'
import { TitleScreen } from './Title'

export function App() {
  const ui = useUI(), g = ui.game, map = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), ink = useRef<InkStage | null>(null), [v, setV] = useState(() => ({ ...layout() })), [flat, setFlat] = useState(false)
  useEffect(() => {
    const k = new InkStage(map.current!), f = new Fx(top.current!); ink.current = k; setFlat(!k.ok); direct(makeDirector(() => ink.current, () => f))
    const r = () => setV({ ...layout() }); addEventListener('resize', r)
    return () => { removeEventListener('resize', r); direct(null); k.destroy(); f.destroy(); ink.current = null }
  }, [])
  useEffect(() => { ink.current?.highlight(ui.hot) }, [ui.hot])
  useEffect(() => { ink.current?.shade(ui.ceremony || ui.curtain || ui.modal ? 1 : 0) }, [ui.ceremony, ui.curtain, ui.modal])
  return <>
    <canvas ref={map} className="paper" aria-hidden="true" style={flat ? { display: 'none' } : undefined} />
    {flat && <img className="flatmap" src="./ink/map.webp" alt="" style={{ left: v.ox - 420 * v.scale, top: v.oy - 190 * v.scale, width: 2760 * v.scale }} />}
    <div className="stage" style={{ transform: `translate(${v.ox}px,${v.oy}px) scale(${v.scale})` }}>
      {ui.screen === 'title' || !g ? <TitleScreen /> : <div className={`table ${ui.paying !== null ? 'paying' : ''}`}><Board g={g} /><Titles g={g} /><Players g={g} /><TopBar /><Actions g={g} /><Hand g={g} /><Market g={g} /></div>}
      {g && ui.ceremony && <CeremonyView g={g} c={ui.ceremony} />}{g && ui.curtain && !ui.ceremony && <Curtain g={g} />}<Modals g={g} />
    </div>
    <canvas ref={top} className="fx" aria-hidden="true" /><div className="flights" aria-hidden="true" />
  </>
}
