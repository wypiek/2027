import { type RefObject, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (tell) => {
      const list = matchMedia(query)
      list.addEventListener('change', tell)
      return () => list.removeEventListener('change', tell)
    },
    () => matchMedia(query).matches,
  )
}
/** Room for the wide layout, where there is a pointer's worth of space at the sides. */
export const useWide = () => useMedia('(min-width: 900px)')

export function useTicker(every: number, on = true) {
  const [, turn] = useState(0)
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => turn((n) => n + 1), every)
    return () => clearInterval(timer)
  }, [every, on])
}
/** Runs the newest version of a handler without waking effects when it changes. */
export function useLatest<T>(value: T) {
  const ref = useRef(value)
  useLayoutEffect(() => void (ref.current = value))
  return ref
}
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const look = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }))
    look()
    const watch = new ResizeObserver(look)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref])
  return size
}
export const useSettled = <T,>(value: T, wait: number) => {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), wait)
    return () => clearTimeout(timer)
  }, [value, wait])
  return settled
}
