import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/** Typing straight onto the poster: the words grow and shrink to fill their box. */
export function FitArea({ value, onChange, placeholder, label, max = 190, min = 18, maxLength, className, autoFocus, center }: { value: string; onChange: (value: string) => void; placeholder: string; label: string; max?: number; min?: number; maxLength?: number; className?: string; autoFocus?: boolean; center?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const mirror = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const shown = value || placeholder
  useLayoutEffect(() => {
    const b = box.current!
    const m = mirror.current!
    const fit = () => {
      let lo = min
      let hi = max
      while (hi - lo > 1) {
        const mid = (lo + hi) / 2
        m.style.fontSize = `${mid}px`
        if (m.offsetHeight <= b.clientHeight && m.scrollWidth <= b.clientWidth) lo = mid
        else hi = mid
      }
      m.style.fontSize = `${Math.floor(lo)}px`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(b)
    void document.fonts.ready.then(fit)
    return () => watch.disconnect()
  }, [shown, max, min])
  useLayoutEffect(() => {
    if (autoFocus) area.current?.focus({ preventScroll: true })
  }, [autoFocus])
  return (
    <div ref={box} className={cn('flex min-h-0 w-full flex-1 items-center', className)} onPointerDown={(e) => e.target === e.currentTarget && (e.preventDefault(), area.current?.focus())}>
      {/* The mirror sets the size; the field lies exactly over it. */}
      <div ref={mirror} className={cn('relative w-full', center && 'text-center')}>
        <div aria-hidden className="invisible py-[0.16em] break-words whitespace-pre-wrap">{shown}{shown.endsWith('\n') ? ' ' : ''}</div>
        <textarea ref={area} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} maxLength={maxLength} spellCheck className={cn('absolute inset-0 block size-full resize-none overflow-hidden bg-transparent py-[0.16em] break-words whitespace-pre-wrap outline-none', center && 'text-center')} style={{ font: 'inherit', letterSpacing: 'inherit', lineHeight: 'inherit', fontStretch: 'inherit' }} />
      </div>
    </div>
  )
}
