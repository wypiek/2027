import { useState } from 'react'
import { addDays, dateNumber, dayNumber, type Day, diffDays, month, weekday } from '@shared/days'
import { Dial } from '@/components/analog-ui/registry/components/analog/Dial'
import { AnalogLightingProvider } from '@/components/analog-ui/registry/hooks/use-analog-lighting'
import { cn } from '@/lib/cn'
import { buzz, sound } from '@/lib/sound'
import { cap } from '@/lib/time'

/** One click of the dial, in degrees: a whole turn is twenty days. */
const CLICK = 18

/** The instrument at the heart of 2027: turn it and the days go by. */
export function DayDial({ day, today, onTurn, size = 176, className }: { day: Day; today: Day; onTurn: (day: Day) => void; size?: number; className?: string }) {
  // The hand may rest between two clicks; the day it points at changes only on the click.
  const [loose, setLoose] = useState(0)
  const angle = dayNumber(day) * CLICK
  const ahead = diffDays(today, day)
  return (
    <div className={cn('analog relative', className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" aria-hidden className="pointer-events-none absolute -inset-[13%] size-[126%] overflow-visible">
        {Array.from({ length: 20 }, (_, i) => {
          const isToday = ((dayNumber(today) % 20) + 20) % 20 === i && Math.abs(ahead) <= 10
          return <line key={i} x1={100} x2={100} y1={isToday ? 0 : 5} y2={isToday ? 15 : 12} stroke="currentColor" strokeWidth={isToday ? 6.5 : 3.2} strokeLinecap="round" opacity={isToday ? 1 : 0.5} transform={`rotate(${i * CLICK} 100 100)`} />
        })}
      </svg>
      <AnalogLightingProvider interactiveLighting>
        <Dial
          mode="encoder"
          variant="chrome"
          step={CLICK}
          coarseStep={CLICK * 7}
          value={angle + loose}
          className="size-full"
          aria-label="Day"
          aria-valuetext={`${cap(weekday(day))} ${dateNumber(day)} ${cap(month(day))}`}
          onChange={(value) => {
            const next = Math.round(value / CLICK)
            setLoose((value - next * CLICK) * 0.35)
            const turned = addDays(today, next - dayNumber(today))
            if (turned === day) return
            sound.tick()
            buzz(5)
            onTurn(turned)
          }}
          onPointerUp={() => setLoose(0)}
        />
      </AnalogLightingProvider>
    </div>
  )
}
