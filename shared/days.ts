/** A calendar day in the viewer's own time zone, as "2027-01-31". */
export type Day = string

export type Tone = {
  name: string
  /** The whole screen. */
  bg: string
  /** The giant numeral. */
  num: string
  /** Text on `bg`. Always clears 4.5:1. */
  ink: string
}

/**
 * Twelve poster inks. Neighbours are chosen to clash a little, so one click of the dial always
 * reads as a different day, and twelve against a seven day week means a calendar never stripes.
 */
export const TONES: Tone[] = [
  { name: 'cobalt', bg: '#2454ff', num: '#8fbaff', ink: '#ffffff' },
  { name: 'tangerine', bg: '#ff7420', num: '#ffc78f', ink: '#2b0e00' },
  { name: 'mint', bg: '#a2ebc0', num: '#1fb56d', ink: '#04301b' },
  { name: 'raspberry', bg: '#dc1a62', num: '#ffa3ca', ink: '#ffffff' },
  { name: 'lemon', bg: '#ffd426', num: '#ff9a0f', ink: '#2e1f00' },
  { name: 'teal', bg: '#006f7c', num: '#58dcd6', ink: '#ffffff' },
  { name: 'bubblegum', bg: '#ff9dd0', num: '#f9479d', ink: '#3a0320' },
  { name: 'pitch', bg: '#00834c', num: '#8bebb5', ink: '#ffffff' },
  { name: 'lilac', bg: '#c9b0ff', num: '#8153ff', ink: '#1e0b4a' },
  { name: 'tomato', bg: '#dd3020', num: '#ffa898', ink: '#ffffff' },
  { name: 'sky', bg: '#8fd0ff', num: '#2c86ff', ink: '#03203d' },
  { name: 'cocoa', bg: '#55281b', num: '#ec9460', ink: '#ffffff' },
]

export const toneByName = (name: string | undefined) => TONES.find((t) => t.name === name) ?? TONES[0]

const MS = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')

/** Days since 1970, ignoring zones: a day is a label, not an instant. */
export const dayNumber = (day: Day) => Math.round(Date.parse(day + 'T00:00:00Z') / MS)
export const dayFromNumber = (n: number): Day => new Date(n * MS).toISOString().slice(0, 10)
export const addDays = (day: Day, by: number): Day => dayFromNumber(dayNumber(day) + by)
export const diffDays = (a: Day, b: Day) => dayNumber(a) - dayNumber(b)

export const localDay = (date = new Date()): Day => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const FIRST = dayNumber('2027-01-01')
/** 1 January 2027 is cobalt; every day after it takes the next ink. */
export const toneOf = (day: Day): Tone => TONES[(((dayNumber(day) - FIRST) % 12) + 12) % 12]

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
export const weekday = (day: Day) => WEEKDAYS[new Date(day + 'T00:00:00Z').getUTCDay()]
export const month = (day: Day) => MONTHS[+day.slice(5, 7) - 1]
export const dateNumber = (day: Day) => String(+day.slice(8))
export const yearOf = (day: Day) => +day.slice(0, 4)
export const isDay = (value: unknown): value is Day =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) && dayFromNumber(dayNumber(value)) === value

/** Every day of a year, in order. */
export const daysOfYear = (year: number): Day[] => {
  const first = dayNumber(`${year}-01-01`)
  return Array.from({ length: dayNumber(`${year + 1}-01-01`) - first }, (_, i) => dayFromNumber(first + i))
}
