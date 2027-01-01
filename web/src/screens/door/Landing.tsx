import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { addDays, type Day, dateNumber, diffDays, month, toneOf, weekday } from '@shared/days'
import type { Face as FaceSpec } from '@shared/face'
import type { StickerId } from '@shared/stickers'
import { useDayInk } from '@/app/Shell'
import { useToday } from '@/app/store'
import { GlassButton } from '@/components/liquid-glass'
import { useWide } from '@/lib/hooks'
import { sound } from '@/lib/sound'
import { cap } from '@/lib/time'
import { DayDial } from '@/ui/DayDial'
import { Face, type Mood } from '@/ui/Face'
import { StickerArt } from '@/ui/StickerArt'
import { Numeral } from '@/ui/Numeral'
import { Wordmark } from '@/ui/Wordmark'

/** The crowd on the front step. They look at you, and they mind being poked. */
const CROWD: { face: FaceSpec; x: number; y: number; size: number }[] = [
  { face: { color: 'bubblegum', shape: 'flower', eyes: 'happy', mouth: 'cat', hat: 'none' }, x: 45, y: 19, size: 128 },
  { face: { color: 'tomato', shape: 'squircle', eyes: 'shades', mouth: 'grin', hat: 'none' }, x: 79, y: 14, size: 146 },
  { face: { color: 'mint', shape: 'egg', eyes: 'cyclops', mouth: 'smirk', hat: 'antenna' }, x: 66, y: 32, size: 186 },
  { face: { color: 'lemon', shape: 'circle', eyes: 'wide', mouth: 'smile', hat: 'sprout' }, x: 92, y: 42, size: 130 },
  { face: { color: 'lilac', shape: 'gem', eyes: 'specs', mouth: 'flat', hat: 'party' }, x: 55, y: 43, size: 128 },
  { face: { color: 'tangerine', shape: 'cookie', eyes: 'sparkle', mouth: 'tongue', hat: 'none' }, x: 73, y: 64, size: 158 },
]
const LOOSE: { id: StickerId; x: number; y: number; turn: number; size: number }[] = [
  { id: 'party', x: 57, y: 76, turn: -9, size: 120 },
  { id: 'heart', x: 86, y: 20, turn: 12, size: 92 },
  { id: 'wow', x: 55, y: 7, turn: -8, size: 104 },
]

function Person({ face, x, y, size, i, tone }: (typeof CROWD)[number] & { i: number; tone: string }) {
  const [mood, setMood] = useState<Mood | undefined>()
  const boop = () => {
    sound.boop()
    setMood('boop')
    setTimeout(() => setMood('glee'), 380)
    setTimeout(() => setMood(undefined), 1500)
  }
  return (
    <motion.button
      type="button"
      aria-label="Boop"
      onClick={boop}
      className="absolute"
      style={{ left: `${x}%`, top: `${y}%`, translate: '-50% -50%' }}
      initial={{ scale: 0, rotate: -40 }}
      animate={{ scale: 1, rotate: 0, y: [0, -9, 0] }}
      transition={{ scale: { type: 'spring', stiffness: 300, damping: 15, delay: 0.25 + i * 0.07 }, rotate: { type: 'spring', stiffness: 200, damping: 12, delay: 0.25 + i * 0.07 }, y: { duration: 3.2 + i * 0.5, repeat: Infinity, ease: 'easeInOut', delay: i * 0.4 } }}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.82, rotate: 12 }}
    >
      <Face face={face} size={size} looks mood={mood} on={tone} />
    </motion.button>
  )
}

const LINES: [(ahead: number) => boolean, string, string][] = [
  [(a) => a === 0, 'Today has its own page', 'Photos, big words, voices, polls. Your friends stick stickers on all of it.'],
  [(a) => a > 0, 'The future takes mail', 'Seal something now and it opens on the day you picked. Not even you can peek.'],
  [(a) => a < 0, 'Yesterday keeps', 'Turn back and everything is where you left it. Nothing disappears, nothing is ranked.'],
]

/** The front door is the product: the year, and a dial that turns it. */
export function Landing() {
  const go = useNavigate()
  const wide = useWide()
  const today = useToday((t) => t.today)
  const [{ day, way }, setDay] = useState<{ day: Day; way: 1 | -1 }>({ day: today, way: 1 })
  const turn = (next: Day) => setDay((d) => ({ day: next, way: next > d.day ? 1 : -1 }))
  useDayInk(day)
  const touched = useRef(false)
  useEffect(() => {
    // Nobody has to find the dial: it turns a few days by itself, once, and comes back.
    const beats = [2200, 2420, 2640, 4600, 4760, 4920].map((at, i) => setTimeout(() => !touched.current && turn(addDays(today, [1, 2, 3, 2, 1, 0][i])), at))
    return () => beats.forEach(clearTimeout)
  }, [today])
  const ahead = diffDays(day, today)
  const [, title, text] = LINES.find(([fits]) => fits(ahead))!
  const tone = toneOf(day).name
  const crowd = wide ? CROWD : CROWD.slice(0, 5).map((p, i) => ({ ...p, size: p.size * 0.56, x: [20, 82, 52, 86, 17][i], y: [16, 15, 25, 36, 38][i] }))
  return (
    <main className="fixed inset-0 isolate overflow-hidden text-day-ink transition-colors duration-500" onPointerDown={() => void (touched.current = true)}>
      <div aria-hidden className="absolute inset-0 -z-10 bg-day transition-colors duration-500" />
      <div aria-hidden className="pointer-events-none absolute text-day-num transition-colors duration-500" style={wide ? { left: '37vw', top: '50%', translate: '0 -52%' } : { left: '50%', top: '27%', translate: '-50% -50%' }}>
        <Numeral day={day} way={way} size={wide ? 'min(56vw, 112vh)' : '74vw'} stretch={wide ? ['151%', '100%'] : ['150%', '88%']} />
      </div>
      {crowd.map((p, i) => <Person key={i} {...p} i={i} tone={tone} />)}
      {wide && LOOSE.map((s, i) => (
        <motion.span key={s.id} drag dragMomentum={false} className="absolute cursor-grab active:cursor-grabbing" style={{ left: `${s.x}%`, top: `${s.y}%` }} initial={{ scale: 2, opacity: 0, rotate: s.turn + 20 }} animate={{ scale: 1, opacity: 1, rotate: s.turn }} whileDrag={{ scale: 1.15 }} transition={{ type: 'spring', stiffness: 600, damping: 20, delay: 0.9 + i * 0.14 }} onDragEnd={sound.smack}>
          <StickerArt id={s.id} size={s.size} />
        </motion.span>
      ))}

      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-5 min-[900px]:px-10 min-[900px]:pt-8">
        <Wordmark size={wide ? 46 : 36} />
        <GlassButton size="lg" onClick={() => go({ to: '/login' })}>Log in</GlassButton>
      </header>

      <div className="absolute inset-x-5 bottom-7 min-[900px]:right-auto min-[900px]:bottom-12 min-[900px]:left-10 min-[900px]:w-[44vw] min-[900px]:max-w-[680px]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={title} initial={{ y: 40 * way, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40 * way, opacity: 0, transition: { duration: 0.12 } }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
            <h1 className="shout text-[clamp(42px,6.1vw,104px)]">{title}</h1>
            <p className="say max-w-[34ch] pt-6 text-[clamp(17px,1.45vw,22px)] leading-[1.32]">{text}</p>
          </motion.div>
        </AnimatePresence>
        <div className="flex items-center gap-4 pt-7">
          <GlassButton size="xl" material="tinted" className="bg-day-ink text-day" onClick={() => go({ to: '/join' })}>Make your face</GlassButton>
        </div>
      </div>

      <div className="absolute right-[-74px] bottom-[338px] flex flex-col items-center gap-7 min-[900px]:right-14 min-[900px]:bottom-14">
        {wide && <p className="say text-[16px]" aria-hidden>{cap(weekday(day))} {dateNumber(day)} {cap(month(day))}</p>}
        <DayDial day={day} today={today} onTurn={(d) => ((touched.current = true), turn(d))} size={wide ? 190 : 148} />
      </div>
    </main>
  )
}
