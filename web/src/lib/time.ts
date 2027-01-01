import { addDays, type Day, dateNumber, diffDays, month, weekday, yearOf } from '@shared/days'
import { useToday } from '@/app/store'

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** How long ago, as short as it can be said. */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (s < 50) return 'now'
  if (s < 3000) return `${Math.max(1, Math.round(s / 60))}m`
  if (s < 79_200) return `${Math.round(s / 3600)}h`
  if (s < 6.5 * 86_400) return `${Math.round(s / 86_400)}d`
  const d = new Date(iso)
  return `${d.getDate()} ${cap(d.toLocaleString('en', { month: 'short' }))}`
}
export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function dayName(day: Day, today = useToday.getState().today) {
  const d = diffDays(day, today)
  if (d === 0) return 'Today'
  if (d === -1) return 'Yesterday'
  if (d === 1) return 'Tomorrow'
  if (d < 0 && d > -7) return cap(weekday(day))
  return `${dateNumber(day)} ${cap(month(day))}${yearOf(day) === yearOf(today) ? '' : ` ${yearOf(day)}`}`
}
export const inDays = (day: Day, today = useToday.getState().today) => {
  const d = diffDays(day, today)
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  if (d === -1) return 'yesterday'
  return d > 0 ? `in ${d} days` : `${-d} days ago`
}
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
/** 03:12:44, or 12d 04h. Padded, so the digits of a counting display keep still. */
export function countdown(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.floor((Date.parse(iso) - now) / 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  const days = Math.floor(s / 86_400)
  if (days > 0) return `${days}d ${two(Math.floor((s % 86_400) / 3600))}h`
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
}
export const seconds = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export { addDays }
