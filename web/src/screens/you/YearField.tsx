import { useNavigate } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { type CSSProperties, Fragment, useMemo, useState } from 'react'
import { dateNumber, type Day, daysOfYear, month, toneOf } from '@shared/days'
import type { Profile } from '@shared/types'
import { useToday } from '@/app/store'
import { cn } from '@/lib/cn'
import { cap, dayName } from '@/lib/time'

/** A year of somebody, one dot a day. The days they said something on have grown into pictures. */
export function YearField({ year, entries, onPick }: { year: number; entries: Profile['year']; onPick: (day: Day) => void }) {
  const today = useToday((t) => t.today)
  const days = useMemo(() => daysOfYear(year), [year])
  const [over, setOver] = useState<Day | null>(null)
  const go = useNavigate()
  const said = over && entries[over]
  return (
    <div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(38px,1fr))] gap-x-1 gap-y-1" onMouseLeave={() => setOver(null)}>
        {days.map((day, i) => {
          const entry = entries[day]
          const first = day.endsWith('-01')
          const past = day <= today
          const name = first && <span className="loud col-span-2 flex h-[42px] items-center pl-1 text-[17px]" style={{ opacity: past ? 1 : 0.5 }}>{cap(month(day)).slice(0, 3)}</span>
          if (!entry && first) return <Fragment key={day}>{name}</Fragment>
          const tone = toneOf(day)
          return (
            <Fragment key={day}>
            {name}
            <motion.button
              type="button"
              onMouseEnter={() => setOver(day)}
              onFocus={() => setOver(day)}
              onClick={() => (entry ? onPick(day) : void go({ to: '/d/$day', params: { day } }))}
              aria-label={`${dayName(day, today)}${entry ? `, ${entry.posts || entry.sealed} ${entry.posts ? 'posts' : 'sealed'}` : ''}`}
              tabIndex={entry ? 0 : -1}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20, delay: Math.min(0.9, i * 0.0022) }}
              className="group grid h-[42px] place-items-center"
            >
              {entry?.cover ? (
                <img src={entry.cover} alt="" loading="lazy" className="size-[42px] rounded-[13px] object-cover transition-transform duration-200 ease-pop group-hover:scale-150 group-hover:rotate-3" />
              ) : entry ? (
                <span className={cn('grid size-[42px] place-items-center text-[17px] transition-transform duration-200 ease-pop group-hover:scale-135', entry.posts ? 'rounded-[13px]' : 'w-[22px] rounded-full')} style={{ background: tone.bg, color: tone.num, fontWeight: 1000, letterSpacing: '-0.05em' } as CSSProperties}>{entry.posts ? dateNumber(day) : ''}</span>
              ) : (
                <span className={cn('rounded-full transition-transform duration-200 ease-pop group-hover:scale-220', day === today ? 'size-4' : 'size-[9px]')} style={{ background: 'currentColor', opacity: day === today ? 1 : past ? 0.34 : 0.14 }} />
              )}
            </motion.button>
            </Fragment>
          )
        })}
      </div>
      <p className="say h-7 pt-3 text-[15px] opacity-70" aria-hidden>{over ? `${dayName(over, today)}${said ? (said.posts ? `, ${said.posts === 1 ? 'one post' : `${said.posts} posts`}` : ', something sealed') : over > today ? '. Not yet' : ''}` : ''}</p>
    </div>
  )
}
