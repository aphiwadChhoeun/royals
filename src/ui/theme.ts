import type { Country, Title } from '../game/data'
import type { RGB } from '../gfx/ink'
export const PIGMENT: Record<Country, string> = { france: '#274a80', britain: '#a8322a', spain: '#a96f0c', german: '#2f663f' }
export const TITLE_WASH: Record<Title, string> = { king: '#c98b2b', princess: '#c0658c', cardinal: '#b23327', duke: '#4d7d43', countess: '#7f9bb8', baron: '#774b8c', marshal: '#3a5078' }
export interface House { name: string; ink: string; on: string; wash: RGB; glyph: string }
/** Player colours follow the box: black, white, grey, purple, orange. Each also has its own emblem. */
export const HOUSES: House[] = [
  { name: 'Habsburg', ink: '#1c1b20', on: '#f3ead7', wash: [.2, .2, .24], glyph: 'M4 25L12 9l4.5 8L20 11l8 14z' },
  { name: 'Stuart', ink: '#f8f3e6', on: '#1c1b20', wash: [.62, .66, .72], glyph: 'M20 5a11.5 11.5 0 1 0 6.5 16.500A9.600 9.600 0 0 1 20 5z' },
  { name: 'Savoy', ink: '#85898f', on: '#fbf6ea', wash: [.5, .52, .55], glyph: 'M12.500 5h7v7.500H27v7h-7.500V27h-7v-7.500H5v-7h7.500z' },
  { name: 'Bourbon', ink: '#6b3a8a', on: '#f8efe0', wash: [.52, .3, .66], glyph: 'M16 9.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM14.700 2.500h2.600v4.500h-2.600zM14.700 25h2.600v4.500h-2.600zM2.500 14.700H7v2.600H2.500zM25 14.700h4.500v2.600H25zM5.500 7.300l1.800-1.800 3.200 3.200-1.800 1.800zM21.500 23.300l1.800-1.800 3.200 3.200-1.800 1.800zM24.700 5.500l1.800 1.800-3.200 3.200-1.800-1.800zM8.700 21.500l1.800 1.800-3.200 3.200-1.800-1.800z' },
  { name: 'Orange', ink: '#d8701a', on: '#fff6e4', wash: [.9, .48, .16], glyph: 'M3 13c4-6 8-6 12-1.500s8 4 13-1.500v5.500c-5 5-9 5-13 .5s-8-3.500-12 2.500zM3 22c4-6 8-6 12-1.500s8 4 13-1.500v5.500c-5 5-9 5-13 .5s-8-3.500-12 2.500z' },
]
/** City plate centres on the 1920x1080 stage. */
export const CITY_AT: Record<string, [number, number]> = {
  edinburgh: [648, 98], dublin: [462, 214], london: [728, 260], berlin: [1206, 158], cologne: [1030, 276], munich: [1176, 424], vienna: [1420, 428],
  paris: [896, 416], rennes: [664, 426], dijon: [992, 562], bordeaux: [716, 566], avignon: [938, 702], salamanca: [520, 660], madrid: [560, 800], barcelona: [772, 732], valencia: [764, 860],
}
export const PLATE_AT: Record<Country, [number, number]> = { britain: [900, 110], german: [1424, 268], france: [414, 438], spain: [366, 800] }
