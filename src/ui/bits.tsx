import type { CSSProperties, ReactNode } from 'react'
import { COUNTRY_NAME, INTRIGUES, TITLE_NAME, type Country, type Title } from '../game/data'
import type { Seal as SealT } from '../game/engine'
import { HOUSES, PIGMENT, TITLE_WASH } from './theme'

export const Mask = ({ img, color, className = '', style }: { img: string; color?: string; className?: string; style?: CSSProperties }) =>
  <i className={`mask ${className}`} style={{ WebkitMaskImage: `url(./ink/${img}.webp)`, maskImage: `url(./ink/${img}.webp)`, background: color, ...style }} />
export const Token = ({ color, size = 26, className = '', style }: { color: number; size?: number; className?: string; style?: CSSProperties }) => {
  const h = HOUSES[color]
  return <span className={`token ${color === 1 ? 'pale' : ''} ${className}`} style={{ width: size, height: size, ...style }} role="img" aria-label={`House ${h.name}`}>
    {color === 1 && <Mask img="token" color="#1c1b20" style={{ inset: '-7%' }} />}<Mask img="token" color={h.ink} /><svg viewBox="0 0 32 32" fill={h.on} fillRule="evenodd"><path d={h.glyph} /></svg></span>
}
export const Crest = ({ c, size = 40, color }: { c: Country; size?: number; color?: string }) => <Mask img={`crest-${c}`} color={color ?? PIGMENT[c]} className="crest" style={{ width: size, height: size * 1.12 }} />
export const Portrait = ({ t, className = '' }: { t: Title; className?: string }) => <span className={`portrait ${className}`}><Mask img="token" color="#f1e8d4" className="pback" /><Mask img="wash1" color={TITLE_WASH[t]} className="pwash" /><img src={`./ink/${t}.webp`} alt={TITLE_NAME[t]} draggable={false} /></span>
const SHAPE = { city: 'hex', country: 'shield', noble: 'round', period: 'square', title: 'round', half: 'round' } as const
export const Seal = ({ kind, vp, country, size = 34, className = '', dim }: { kind: SealT['kind']; vp: ReactNode; country?: Country; size?: number; className?: string; dim?: boolean }) =>
  <span className={`seal ${className} ${dim ? 'dim' : ''}`} style={{ width: size, height: size * 1.08, fontSize: size * .56 }}><Mask img={`seal-${SHAPE[kind]}`} color={country ? PIGMENT[country] : '#23303c'} /><b>{vp}</b></span>

export const CountryCard = ({ c, className = '' }: { c: Country; className?: string }) => <span className={`card face ${c} ${className}`}>
  <Mask img="wash2" color={PIGMENT[c]} className="cwash" /><Crest c={c} size={66} /><em>{COUNTRY_NAME[c]}</em></span>
export const IntrigueCard = ({ i, className = '' }: { i: number; className?: string }) => { const [a, b] = INTRIGUES[i]; return <span className={`card intr ${className}`}>
  <Mask img="wash2" color={PIGMENT[a]} className="iw a" /><Mask img="wash3" color={PIGMENT[b]} className="iw b" /><Mask img="stroke3" color="#efe6d2" className="slash" /><Crest c={a} size={44} color="#f3ead7" /><Crest c={b} size={44} color="#f3ead7" /><em>Intrigue</em></span> }
export const CardBack = ({ kind, className = '' }: { kind: 'country' | 'intrigue'; className?: string }) => <span className={`card back ${kind} ${className}`}><Mask img={kind === 'country' ? 'enso1' : 'splat3'} color={kind === 'country' ? '#d9c9a4' : '#a8322a'} className="mark" />{kind === 'country' ? <b>R</b> : null}</span>
export const Brush = ({ children, onClick, disabled, tone = 'ink', n = 1, className = '', title }: { children: ReactNode; onClick?: () => void; disabled?: boolean; tone?: 'ink' | 'red' | 'faint'; n?: number; className?: string; title?: string }) =>
  <button className={`brush ${tone} ${className}`} onClick={onClick} disabled={disabled} title={title}><Mask img={`stroke${n}`} /><span>{children}</span></button>
