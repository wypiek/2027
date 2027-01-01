import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/** “2027”. The zero is awake: it blinks, and watches the pointer. */
export function Wordmark({ size = 30, className, mood }: { size?: number; className?: string; mood?: 'glee' }) {
  const eyes = useRef<SVGGElement>(null)
  useEffect(() => {
    let frame = 0
    const look = (e: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const g = eyes.current
        if (!g) return
        const r = g.ownerSVGElement!.getBoundingClientRect()
        const dx = e.clientX - (r.left + r.width / 2)
        const dy = e.clientY - (r.top + r.height / 2)
        const far = Math.hypot(dx, dy) || 1
        const reach = Math.min(1, far / Math.max(120, r.width * 1.4))
        g.style.transform = `translate(${((dx / far) * reach * 13).toFixed(1)}px, ${((dy / far) * reach * 12).toFixed(1)}px)`
      })
    }
    addEventListener('pointermove', look, { passive: true })
    return () => (removeEventListener('pointermove', look), cancelAnimationFrame(frame))
  }, [])
  return (
    <span role="img" aria-label="2027" className={cn('inline-flex items-center leading-none select-none', className)} style={{ fontSize: size, fontWeight: 1000, fontStretch: '128%', letterSpacing: '-0.05em', height: '0.74em' }}>
      <span aria-hidden>2</span>
      <svg aria-hidden viewBox="0 0 100 78" className="overflow-visible" style={{ height: '0.735em', width: '0.94em', margin: '0 0.035em 0 0.05em' }}>
        <rect width={100} height={78} rx={39} fill="currentColor" />
        <g ref={eyes} style={{ transition: 'transform .16s ease-out' }} fill="var(--word-eye, var(--day-bg))" stroke="var(--word-eye, var(--day-bg))">
          {mood === 'glee' ? (
            <path d="M24 44q9-13 18 0M58 44q9-13 18 0" fill="none" strokeWidth={7} strokeLinecap="round" />
          ) : (
            <g className="face-eyes" style={{ transformOrigin: '50px 39px' }} stroke="none">
              <rect x={25} y={20} width={17} height={38} rx={8.5} />
              <rect x={58} y={20} width={17} height={38} rx={8.5} />
            </g>
          )}
        </g>
      </svg>
      <span aria-hidden>27</span>
    </span>
  )
}
