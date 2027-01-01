import { AnimatePresence, motion } from 'motion/react'
import { type Day, dateNumber } from '@shared/days'
import { cn } from '@/lib/cn'

const roll = { type: 'spring', stiffness: 260, damping: 24, mass: 0.9 } as const

/** The date, as big as the screen lets it be. Each digit rolls on its own. */
export function Numeral({ day, way, className, size, stretch = ['150%', '92%'] }: { day: Day; way: 1 | -1; className?: string; size: string; stretch?: [string, string] }) {
  const digits = dateNumber(day).split('')
  return (
    <div aria-hidden className={cn('flex select-none', className)} style={{ fontSize: size, height: '0.74em', lineHeight: '0.74em', fontWeight: 1000, letterSpacing: '-0.06em', fontStretch: digits.length > 1 ? stretch[1] : stretch[0] }}>
      <AnimatePresence initial={false} mode="popLayout" custom={way}>
        {digits.map((digit, i) => (
          // Counted from the right, so the units keep their place when a ten appears.
          <motion.span
            key={`${digits.length - i}:${digit}`}
            custom={way}
            layout="position"
            className="block origin-center will-change-transform"
            variants={{
              in: (w: number) => ({ y: `${w * 85}%`, opacity: 0, scaleY: 1.3, scaleX: 0.86 }),
              on: { y: 0, opacity: 1, scaleY: 1, scaleX: 1 },
              out: (w: number) => ({ y: `${w * -85}%`, opacity: 0, scaleY: 1.3, scaleX: 0.86 }),
            }}
            initial="in"
            animate="on"
            exit="out"
            transition={{ ...roll, delay: i * 0.025 }}
          >
            {digit}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}
