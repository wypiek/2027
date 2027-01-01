import { create } from 'zustand'
import { type Day, localDay } from '@shared/days'
import type { StickerId } from '@shared/stickers'
import type { Person } from '@shared/types'
import type { Scope } from '@/lib/api'

type Boop = { key: number; from: Person }
type State = {
  /** The day on screen. The dial, the arrow keys and links all turn this. */
  day: Day
  /** Which way the last turn went, so things can leave and arrive the right way round. */
  way: 1 | -1
  scope: Scope
  lastSticker: StickerId
  online: Set<string>
  typing: Record<string, Record<string, number>>
  here: Record<string, string[]>
  boops: Boop[]
  composing: boolean
  /** On a phone, whether the day's posts have been scrolled up under the top bar. */
  scrolled: boolean
  turnTo: (day: Day) => void
  set: (part: Partial<State>) => void
}
export const useApp = create<State>()((set) => ({
  day: localDay(),
  way: 1,
  scope: 'friends',
  lastSticker: 'heart',
  online: new Set(),
  typing: {},
  here: {},
  boops: [],
  composing: false,
  scrolled: false,
  turnTo: (day) => set((s) => (s.day === day ? s : { day, way: day > s.day ? 1 : -1 })),
  set: (part) => set(part),
}))

/** Today, kept right across midnight. */
export const useToday = create<{ today: Day }>()(() => ({ today: localDay() }))
setInterval(() => {
  const now = localDay()
  const { today } = useToday.getState()
  if (now === today) return
  useToday.setState({ today: now })
  if (useApp.getState().day === today) useApp.getState().turnTo(now)
}, 10_000)
