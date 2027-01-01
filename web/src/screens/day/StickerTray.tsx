import { animate, motion, useMotionValue, useSpring, useTransform, useVelocity } from 'motion/react'
import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { STICKERS, type StickerId } from '@shared/stickers'
import { GlassCard } from '@/components/liquid-glass'
import { cn } from '@/lib/cn'
import { sound } from '@/lib/sound'
import { STICKER_NAMES, StickerArt } from '@/ui/StickerArt'
import { hold, postAt, stick, useHeld } from './stick'

/** The sticker in your fingers. It swings behind the pointer, and flies home if let go over nothing. */
function InHand() {
  const held = useHeld((h) => h)
  const x = useMotionValue(held?.x ?? 0)
  const y = useMotionValue(held?.y ?? 0)
  const lean = useSpring(useTransform(useVelocity(x), [-1400, 1400], [-26, 26]), { stiffness: 260, damping: 16 })
  useEffect(() => {
    if (!held) return
    x.set(held.x)
    y.set(held.y)
  }, [held, x, y])
  if (!held) return null
  return createPortal(
    <motion.div className="pointer-events-none fixed top-0 left-0 z-[90]" style={{ x, y, rotate: lean }}>
      <motion.div initial={{ scale: 0.7 }} animate={{ scale: held.over ? 1.06 : 1.28 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="-translate-x-1/2 -translate-y-1/2">
        <StickerArt id={held.sticker} size={96} />
      </motion.div>
    </motion.div>,
    document.body,
  )
}

/** The sheet of stickers, without its backing. `onTap` is what a press without a drag does. */
export function StickerSheet({ onTap, size = 58, className }: { onTap?: (id: StickerId) => void; size?: number; className?: string }) {
  const start = useRef<{ id: StickerId; x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const inHand = useHeld((h) => h?.sticker)
  const down = (id: StickerId) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    start.current = { id, x: e.clientX, y: e.clientY, moved: false }
    dragged.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent) => {
    const s = start.current
    if (!s) return
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 7) return
    if (!s.moved) sound.pop()
    s.moved = dragged.current = true
    hold({ sticker: s.id, x: e.clientX, y: e.clientY, over: postAt(e.clientX, e.clientY)?.id ?? null })
  }
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = start.current
    start.current = null
    if (!s?.moved) return
    const on = e.type === 'pointerup' ? postAt(e.clientX, e.clientY) : null
    if (on) {
      hold(null)
      return void stick({ id: on.id }, s.id, on.x, on.y)
    }
    // Nothing there: back to the sheet.
    const r = e.currentTarget.getBoundingClientRect()
    const to = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    const from = { x: e.clientX, y: e.clientY }
    animate(0, 1, { type: 'spring', stiffness: 320, damping: 30, onUpdate: (t) => hold({ sticker: s.id, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, over: null }), onComplete: () => hold(null) })
  }
  return (
    <>
      <div className={className}>
        {STICKERS.map((id) => (
          <button
            key={id}
            type="button"
            aria-label={`${STICKER_NAMES[id]} sticker`}
            className={cn('shrink-0 touch-pan-x cursor-grab rounded-2xl transition-[transform,opacity] duration-200 ease-pop hover:-translate-y-1 hover:scale-110 hover:-rotate-6 active:cursor-grabbing', inHand === id && 'opacity-25')}
            onPointerDown={down(id)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onDragStart={(e) => e.preventDefault()}
            // A drag ends in a click as well. One without a pointer (`detail` is 0) is the keyboard.
            onClick={(e) => (e.detail === 0 || !dragged.current) && onTap?.(id)}
          >
            <StickerArt id={id} size={size} />
          </button>
        ))}
      </div>
      <InHand />
    </>
  )
}

export function StickerTray({ onClose, className }: { onClose: () => void; className?: string }) {
  const carrying = useHeld((h) => Boolean(h))
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <motion.div
      role="dialog"
      aria-label="Stickers"
      className={cn('absolute left-1/2 z-40', className)}
      initial={{ x: '-50%', y: 70, scale: 0.7, opacity: 0 }}
      animate={{ x: '-50%', y: carrying ? 26 : 0, scale: 1, opacity: 1 }}
      exit={{ x: '-50%', y: 60, scale: 0.8, opacity: 0, transition: { duration: 0.16 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
    >
      <GlassCard className="rounded-[2rem] px-5 pt-4 pb-5">
        <p className="say pb-3 text-center text-[15px]">Drag one onto a post. Double-click sticks your last one again.</p>
        <StickerSheet className="grid grid-cols-10 gap-2.5" />
      </GlassCard>
    </motion.div>
  )
}
