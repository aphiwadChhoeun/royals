export const COUNTRIES = ['france', 'britain', 'spain', 'german'] as const
export type Country = (typeof COUNTRIES)[number]
export const TITLES = ['marshal', 'baron', 'countess', 'duke', 'cardinal', 'princess', 'king'] as const // ascending rank
export type Title = (typeof TITLES)[number]

export const COUNTRY_NAME: Record<Country, string> = { france: 'France', britain: 'Britain', spain: 'Spain', german: 'German States' }
export const TITLE_NAME: Record<Title, string> = { marshal: 'Marshal', baron: 'Baron', countess: 'Countess', duke: 'Duke', cardinal: 'Cardinal', princess: 'Princess', king: 'King' }
/** Country cards needed to occupy a position of this title. */
export const COST: Record<Title, number> = { marshal: 1, baron: 2, countess: 3, duke: 4, cardinal: 5, princess: 6, king: 8 }
/** Victory points of the Title scoring marker (a half is worth half). */
export const TITLE_VP: Record<Title, number> = { marshal: 4, baron: 6, countess: 8, duke: 10, cardinal: 12, princess: 14, king: 16 }
export const rank = (t: Title) => TITLES.indexOf(t)

export interface City { id: string; name: string; country: Country; bonus: number; capital?: boolean; slots: { title: Title; influence: number }[] }
const c = (name: string, country: Country, bonus: number, ...slots: [Title, number][]): City =>
  ({ id: name.toLowerCase(), name, country, bonus, capital: slots[0][0] === 'king', slots: slots.map(([title, influence]) => ({ title, influence })) })

/** Transcribed from source/board.png. */
export const CITIES: City[] = [
  c('Edinburgh', 'britain', 4, ['princess', 2], ['duke', 1]),
  c('Dublin', 'britain', 2, ['duke', 2], ['countess', 1]),
  c('London', 'britain', 8, ['king', 4], ['cardinal', 3]),
  c('Berlin', 'german', 1, ['baron', 2], ['marshal', 1]),
  c('Cologne', 'german', 3, ['cardinal', 2], ['baron', 1]),
  c('Munich', 'german', 5, ['duke', 2], ['countess', 1]),
  c('Vienna', 'german', 7, ['king', 4], ['princess', 2]),
  c('Paris', 'france', 5, ['king', 4], ['princess', 2]),
  c('Rennes', 'france', 4, ['cardinal', 2], ['countess', 1]),
  c('Dijon', 'france', 3, ['princess', 2], ['baron', 1]),
  c('Bordeaux', 'france', 1, ['duke', 2], ['marshal', 1]),
  c('Avignon', 'france', 2, ['baron', 2]),
  c('Salamanca', 'spain', 4, ['countess', 2], ['baron', 1]),
  c('Barcelona', 'spain', 3, ['cardinal', 2], ['marshal', 1]),
  c('Madrid', 'spain', 6, ['king', 4]),
  c('Valencia', 'spain', 2, ['duke', 2], ['marshal', 1]),
]

export interface Pos { id: number; city: number; country: Country; title: Title; influence: number }
export const POSITIONS: Pos[] = CITIES.flatMap((ct, city) => ct.slots.map(s => ({ id: 0, city, country: ct.country, ...s }))).map((p, id) => ({ ...p, id }))
export const citiesOf = (k: Country) => CITIES.map((x, i) => [x, i] as const).filter(([x]) => x.country === k).map(([, i]) => i)

export const COUNTRY_BONUS: Record<Country, number[]> = { france: [7, 6], britain: [5, 3], spain: [6, 4], german: [8, 5] }
export const NOBLE_BONUS = [16, 12, 8]
export const PERIOD_VP: Record<Country, [number, number]> = { france: [10, 4], britain: [8, 3], spain: [7, 4], german: [6, 5] }
export const PERIOD_YEARS = [1648, 1680, 1714]

export const DECK: Record<Country, number> = { france: 31, german: 26, britain: 22, spain: 20 }
export const REMOVED: Record<number, Record<Country, number>> = {
  2: { france: 11, german: 9, britain: 8, spain: 6 }, 3: { france: 9, german: 8, britain: 7, spain: 6 },
  4: { france: 6, german: 5, britain: 5, spain: 4 }, 5: { france: 0, german: 0, britain: 0, spain: 0 },
}
export const FIRST_DRAW: Record<number, number[]> = { 2: [2, 3], 3: [1, 2, 3], 4: [1, 1, 2, 3], 5: [1, 1, 2, 2, 3] }
export type Intrigue = readonly [Country, Country]
export const INTRIGUES: Intrigue[] = [['france', 'german'], ['france', 'britain'], ['france', 'spain'], ['german', 'britain'], ['german', 'spain'], ['britain', 'spain']]
export const COUNTRY_LIMIT = 12
export const INTRIGUE_LIMIT = 4
export const WILD_COUNTRY = 3
export const WILD_INTRIGUE = 2
