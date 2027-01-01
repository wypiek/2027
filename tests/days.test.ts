import { describe, expect, it } from 'vitest'
import { addDays, daysOfYear, diffDays, isDay, localDay, TONES, toneOf } from '../shared/days'

describe('days', () => {
  it('step over the end of a year and a leap day', () => {
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(diffDays('2028-03-01', '2028-02-28')).toBe(2)
  })
  it('fill a year exactly', () => {
    expect(daysOfYear(2027)).toHaveLength(365)
    expect(daysOfYear(2028)).toHaveLength(366)
  })
  it('never wear the colour of the day before', () => {
    for (const day of daysOfYear(2027)) expect(toneOf(day).name).not.toBe(toneOf(addDays(day, 1)).name)
  })
  it('are days', () => {
    expect(isDay('2027-02-29')).toBe(false)
    expect(isDay('2027-2-1')).toBe(false)
    expect(isDay(localDay())).toBe(true)
  })
})

/** WCAG contrast of two hex colours. */
const contrast = (a: string, b: string) => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
describe('tones', () => {
  it.each(TONES.map((t) => [t.name, t] as const))('%s can be read on its own colour', (_name, tone) => {
    expect(contrast(tone.bg, tone.ink)).toBeGreaterThan(4.5)
  })
})
