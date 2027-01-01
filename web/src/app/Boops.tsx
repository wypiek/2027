import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { Person } from '@shared/types'
import { Face, type Mood } from '@/ui/Face'
import { useApp } from './store'

/** Somebody booped you: they bounce off the glass of your screen, and the screen feels it. */
function Boop({ from, onDone }: { from: Person; onDone: () => void }) {
  const [mood, setMood] = useState<Mood>('wow')
  useEffect(() => {
    const app = document.getElementById('root')
    const calm = document.documentElement.dataset.motion === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches
    const beats = [
      setTimeout(() => {
        setMood('boop')
        if (!calm) app?.animate([{ transform: 'none' }, { transform: 'translate(0, 16px) scale(1.012)' }, { transform: 'translate(-7px, -8px)' }, { transform: 'translate(5px, 4px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
      }, 330),
      setTimeout(() => setMood('glee'), 800),
      setTimeout(onDone, 1900),
    ]
    return () => beats.forEach(clearTimeout)
  }, [onDone])
  return (
    <motion.div role="status" className="absolute inset-0 grid place-items-center" exit={{ opacity: 0 }}>
      <motion.div
        className="flex flex-col items-center gap-6"
        initial={{ scale: 0.1, y: '60vh', rotate: -40 }}
        animate={{ scale: [0.1, 1.35, 0.94, 1], y: ['60vh', '0vh', '3vh', '0vh'], rotate: [-40, 6, -4, 0] }}
        exit={{ y: '-90vh', rotate: 30, transition: { duration: 0.4, ease: [0.6, 0, 0.9, 0.5] } }}
        transition={{ duration: 0.72, times: [0, 0.46, 0.76, 1], ease: 'easeOut' }}
      >
        <Face face={from.face} photo={from.photo} size={Math.min(360, innerWidth * 0.72)} mood={mood} looks />
        <p className="loud rounded-full bg-[#0c0c0e] px-6 py-3 text-[24px] text-white">{from.name} booped you</p>
      </motion.div>
    </motion.div>
  )
}

export function Boops() {
  const boop = useApp((s) => s.boops[0])
  return (
    <div className="pointer-events-none fixed inset-0 z-[80]">
      <AnimatePresence mode="wait">{boop && <Boop key={boop.key} from={boop.from} onDone={() => useApp.setState((s) => ({ boops: s.boops.slice(1) }))} />}</AnimatePresence>
    </div>
  )
}
