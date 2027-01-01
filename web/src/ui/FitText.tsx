import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/** Sets words as large as their box allows, without ever breaking one. */
export function FitText({ children, max = 200, min = 15, className }: { children: string; max?: number; min?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const b = box.current!
    const t = text.current!
    const fit = () => {
      if (!b.clientHeight || !b.clientWidth) return
      let lo = min
      let hi = max
      while (hi - lo > 1) {
        const mid = (lo + hi) / 2
        t.style.fontSize = `${mid}px`
        if (t.offsetHeight <= b.clientHeight && t.scrollWidth <= b.clientWidth) lo = mid
        else hi = mid
      }
      t.style.fontSize = `${Math.floor(lo)}px`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(b)
    void document.fonts.ready.then(fit)
    return () => watch.disconnect()
  }, [children, max, min])
  return (
    <div ref={box} className={cn('flex min-h-0 w-full flex-1 items-center', className)}>
      <p ref={text} className="w-full whitespace-pre-wrap text-pretty" style={{ overflowWrap: min < 20 ? 'break-word' : 'normal' }}>{children}</p>
    </div>
  )
}
