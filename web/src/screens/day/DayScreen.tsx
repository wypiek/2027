import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Lock, MessageCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, type Day, dateNumber, diffDays, month, toneOf, weekday, yearOf } from '@shared/days'
import type { Post } from '@shared/types'
import { useApp, useToday } from '@/app/store'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { api, keys, queries, type Scope } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useLatest, useSettled, useSize, useWide } from '@/lib/hooks'
import { ago, cap, clock, count, dayName, inDays } from '@/lib/time'
import { DayDial } from '@/ui/DayDial'
import { Face } from '@/ui/Face'
import { Numeral } from '@/ui/Numeral'
import { Capsule } from './Capsule'
import { opened } from './origin'
import { PostFace, shapeOf, Stickers, usePress } from './PostCard'

const HEAD = 50
const FOOT = 50
const GAP = 22

export const SCOPES = [{ value: 'friends', label: 'Friends' }, { value: 'everyone', label: 'Everyone' }] as const

/** The colour of the day. A slow turn washes in from the dial; a quick one just flicks through. */
function Paint({ day, from }: { day: Day; from: string }) {
  const [coats, setCoats] = useState([{ key: 0, bg: toneOf(day).bg }])
  const last = useRef({ day, at: 0, key: 0 })
  useEffect(() => {
    if (last.current.day === day) return
    const quick = performance.now() - last.current.at < 260
    const key = last.current.key + 1
    last.current = { day, at: performance.now(), key }
    const coat = { key, bg: toneOf(day).bg }
    setCoats((c) => (quick ? [coat] : [...c.slice(-2), coat]))
  }, [day])
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {coats.map((coat, i) => (
        <motion.div
          key={coat.key}
          className="absolute inset-0"
          style={{ background: coat.bg }}
          initial={i === 0 ? false : { clipPath: `circle(0% at ${from})` }}
          animate={{ clipPath: `circle(150% at ${from})` }}
          transition={{ duration: 0.75, ease: [0.3, 0.7, 0.2, 1] }}
          onAnimationComplete={() => setCoats((c) => (c.length > 1 && c.at(-1)?.key === coat.key ? [coat] : c))}
        />
      ))}
    </div>
  )
}

/** Whoever posted it, peeking over the top of their own post. */
function Peek({ post, room }: { post: Post; room: number }) {
  const go = useNavigate()
  return (
    <button
      type="button"
      onClick={() => go({ to: '/u/$username', params: { username: post.author.username } })}
      className="group/peek relative flex w-full items-end gap-2.5 text-left text-day-ink"
      style={{ height: HEAD, paddingLeft: room < 250 ? 10 : 24 }}
      aria-label={`${post.author.name}’s profile`}
    >
      <span className="h-full w-[64px] shrink-0">
        <span className="block translate-y-[3px] transition-transform duration-300 ease-pop group-hover/card:-translate-y-1 group-hover/peek:-translate-y-2">
          <Face face={post.author.face} photo={post.author.photo} size={64} looks on={toneOf(post.day).name} />
        </span>
      </span>
      <span className="say min-w-0 truncate pb-2 text-[17px]" style={{ maxWidth: room - 88 }}>
        {room < 250 ? post.author.name.split(' ')[0] : post.author.name}
        <span className="ml-2 opacity-60">{ago(post.createdAt)}</span>
      </span>
    </button>
  )
}

function Card({ post, height, width }: { post: Post; height: number; width?: number }) {
  const go = useNavigate()
  const box = useRef<HTMLDivElement>(null)
  const w = width ?? height * shapeOf(post)
  const isOpen = opened.use((o) => o.id === post.id)
  const open = () => {
    opened.from(post, box.current)
    void go({ to: '/p/$id', params: { id: post.id } })
  }
  const press = usePress(post, open)
  return (
    <article className="group/card relative shrink-0" style={{ width: w }} aria-label={`${post.author.name}: ${post.body || post.kind}`}>
      <Peek post={post} room={w} />
      <div
        ref={box}
        data-card={post.id}
        role="button"
        tabIndex={0}
        aria-label="Open post"
        className="relative z-10 transition-transform duration-300 ease-pop hover:scale-[1.012] active:scale-[0.985]"
        style={{ height, width: w, visibility: isOpen ? 'hidden' : undefined, touchAction: 'manipulation' }}
        {...press}
        onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && open()}
      >
        <PostFace post={post}>
          <Stickers post={post} size={Math.max(70, Math.min(112, height * 0.23))} />
        </PostFace>
      </div>
      <button type="button" onClick={open} tabIndex={-1} className="flex w-full items-start gap-3 pt-3 pr-2 pl-3 text-left text-day-ink" style={{ minHeight: FOOT }}>
        <span className="say line-clamp-2 min-w-0 flex-1 text-[16px] leading-[1.25]">{post.kind === 'photo' ? post.body : ''}</span>
        {post.place && <span className="say mt-px shrink-0 truncate text-[14px] opacity-65" style={{ maxWidth: w * 0.4 }}>{post.place.name}</span>}
        {post.comments > 0 && (
          <span className="say flex shrink-0 items-center gap-1 text-[15px]" aria-label={count(post.comments, 'comment')}>
            <MessageCircle size={18} strokeWidth={2.8} />
            {post.comments}
          </span>
        )}
      </button>
    </article>
  )
}

function Sealed({ post, height }: { post: Post; height: number }) {
  const go = useNavigate()
  return (
    <article className="shrink-0 text-day-ink" aria-label={`A capsule from ${post.author.name}`}>
      <button type="button" onClick={() => go({ to: '/p/$id', params: { id: post.id } })} className="block text-left">
        <Capsule post={post} height={height} />
        <span className="say flex items-center justify-center gap-1.5 pt-3 text-[16px]" style={{ height: FOOT }}>
          <Lock size={15} strokeWidth={3.2} />
          {post.author.name}
        </span>
      </button>
    </article>
  )
}

/** Posts set out like things on a table: different sizes, never a grid. */
type Slot = { posts: Post[]; height: number; drop: number }
const HEIGHTS = [1, 0.8, 0.92, 0.74, 0.96, 0.84]
const DROPS = [0, 0.85, 0.2, 1, 0.1, 0.6]
const light = (p?: Post) => p && !p.sealed && (p.kind === 'words' || p.kind === 'voice')
function setOut(posts: Post[], room: number): Slot[] {
  const slots: Slot[] = []
  for (let i = 0; i < posts.length; i++) {
    const at = slots.length
    if (light(posts[i]) && light(posts[i + 1]) && room > 460) {
      slots.push({ posts: [posts[i], posts[i + 1]], height: (room - HEAD) / 2 - 8, drop: 0 })
      i++
      continue
    }
    const height = Math.round(room * (light(posts[i]) ? Math.min(0.78, HEIGHTS[at % 6]) : HEIGHTS[at % 6]))
    slots.push({ posts: [posts[i]], height, drop: (room - height) * DROPS[at % 6] })
  }
  return slots
}

const cardMotion = {
  in: (way: number) => ({ x: way * 260, rotate: way * 7, scale: 0.82, opacity: 0 }),
  on: (i: number) => ({ x: 0, rotate: 0, scale: 1, opacity: 1, transition: { type: 'spring' as const, stiffness: 300, damping: 27, delay: Math.min(i, 7) * 0.045 } }),
}

function Nothing({ day, today, scope, onWrite }: { day: Day; today: Day; scope: Scope; onWrite: () => void }) {
  const ahead = diffDays(day, today)
  const said = ahead > 0 ? `Nothing’s sealed for ${ahead === 1 ? 'tomorrow' : 'this day'} yet` : ahead === 0 ? (scope === 'friends' ? 'Nobody’s said anything yet' : 'It’s very quiet out there') : 'Nothing happened. Officially'
  return (
    <div className="flex max-w-[20ch] flex-col items-start gap-6 text-day-ink">
      <p className="loud text-[clamp(34px,4.4vw,60px)]">{said}</p>
      {ahead >= 0 && (
        <GlassButton size="lg" material="tinted" className="bg-day-ink text-day" onClick={onWrite}>
          {ahead > 0 ? 'Send something ahead' : 'Go first'}
        </GlassButton>
      )}
    </div>
  )
}

export function DayScreen() {
  const go = useNavigate()
  const wide = useWide()
  const { day, way, scope, turnTo, set } = useApp()
  const today = useToday((t) => t.today)
  const settled = useSettled(day, 190)
  const stage = useRef<HTMLDivElement>(null)
  const size = useSize(stage)
  const ahead = diffDays(day, today)

  const { data, isPending } = useQuery({ queryKey: keys.day(settled, scope), queryFn: () => api.day(settled, scope) })
  const { data: calendar } = useQuery({ queryKey: keys.calendar(scope), queryFn: () => api.calendar(scope) })
  useEffect(() => {
    // The days either side are ready before they are turned to.
    for (const by of [-1, 1]) {
      const near = addDays(settled, by)
      void queries.prefetchQuery({ queryKey: keys.day(near, scope), queryFn: () => api.day(near, scope) })
    }
  }, [settled, scope])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, [role=slider], [role=spinbutton], [role=tab], [role=dialog], [role=radio]')) return
      if (opened.now().id) return
      if (e.key === 'ArrowLeft') turnTo(addDays(useApp.getState().day, -1))
      if (e.key === 'ArrowRight') turnTo(addDays(useApp.getState().day, 1))
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [turnTo])

  const more = useLatest(async () => {
    if (!data?.more) return
    const next = await api.day(settled, scope, data.posts.at(-1)?.id)
    queries.setQueryData(keys.day(settled, scope), { posts: [...data.posts, ...next.posts.filter((p) => !data.posts.some((q) => q.id === p.id))], more: next.more })
  })
  const write = () => set({ composing: true })
  const there = calendar?.[day]
  const resting = settled === day
  const reading = opened.use((o) => Boolean(o.id))
  const dial = Math.min(168, size.height * 0.19)
  const room = size.height - 92 - HEAD - dial - 78
  const slots = useMemo(() => (wide && data ? setOut(data.posts, room) : []), [data, room, wide])
  const back = addDays(day, -1)
  const backTone = toneOf(back)

  const label = (
    <div className="text-day-ink">
      <p className="loud text-[clamp(30px,3.3vw,50px)]">{cap(weekday(day))}</p>
      <p className="loud text-[clamp(30px,3.3vw,50px)] opacity-60">{cap(month(day))}{yearOf(day) !== 2027 && ` ${yearOf(day)}`}</p>
    </div>
  )
  const tally = ahead > 0 ? (there?.sealed ? `${count(there.sealed, 'thing')} sealed, ${inDays(day, today)}` : cap(inDays(day, today))) : ahead < 0 ? cap(inDays(day, today)) : `${clock(new Date().toISOString())}`

  return (
    <section ref={stage} aria-label={`${cap(weekday(day))} ${dateNumber(day)} ${cap(month(day))}`} className="absolute inset-0 overflow-hidden">
      <Paint day={day} from={wide ? 'calc(100% - 124px) calc(100% - 120px)' : '100% 76%'} />

      <div className={cn('pointer-events-none absolute text-day-num', wide ? 'top-1/2 left-[2.2vw] -translate-y-[56%]' : 'top-[96px] left-[3vw]')}>
        <Numeral day={day} way={way} size={wide ? 'min(44vw, 92vh)' : '64vw'} stretch={wide ? undefined : ['150%', '78%']} />
      </div>

      {wide ? (
        <div className="absolute inset-0">
          <div className={cn('pointer-events-none absolute bottom-7 left-8 transition-opacity duration-300', reading && 'opacity-0')}>{label}<p className="say pt-2 text-[16px] text-day-ink opacity-70">{tally}</p></div>
          <AnimatePresence custom={way}>
            {resting && data && (
              <motion.div
                key={`${settled}-${scope}`}
                initial="in"
                animate="on"
                exit={{ opacity: 0, x: way * -90, scale: 0.97, transition: { duration: 0.14 } }}
                className="no-bar absolute inset-0 overflow-x-auto overflow-y-hidden overscroll-x-contain"
                inert={reading}
                onWheel={(e) => {
                  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
                }}
                onScroll={(e) => {
                  const el = e.currentTarget
                  if (el.scrollWidth - el.scrollLeft - el.clientWidth < 1200) void more.current()
                }}
              >
                <div className="flex h-full w-max items-start pt-[92px] pr-[300px] transition-opacity duration-300" style={{ opacity: reading ? 0 : 1, gap: GAP + 8, paddingLeft: data.posts.length ? '37vw' : '48vw' }}>
                  {data.posts.length === 0 && (
                    <motion.div custom={0} variants={{ in: { opacity: 0, y: 40 }, on: cardMotion.on(0) && { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } } }} style={{ paddingTop: room * 0.34 }}>
                      <Nothing day={day} today={today} scope={scope} onWrite={write} />
                    </motion.div>
                  )}
                  {slots.map((slot, i) => (
                    <motion.div
                      key={slot.posts[0].id}
                      className="flex flex-col"
                      style={{ marginTop: slot.drop, gap: 0 }}
                      variants={{ in: cardMotion.in(way), on: cardMotion.on(i) }}
                    >
                      {slot.posts.map((post, n) =>
                        post.sealed ? (
                          <div key={post.id} style={{ paddingTop: HEAD * 0.4 }}><Sealed post={post} height={Math.min(slot.height, 470)} /></div>
                        ) : (
                          <div key={post.id} style={{ marginBottom: slot.posts.length > 1 && n === 0 ? 16 - FOOT : 0 }}>
                            <Card post={post} height={slot.height} width={slot.posts.length > 1 ? Math.max(...slot.posts.map((p) => slot.height * shapeOf(p))) : undefined} />
                          </div>
                        ),
                      )}
                    </motion.div>
                  ))}
                  {data.posts.length > 0 && !data.more && ahead <= 0 && (
                    <motion.button
                      type="button"
                      onClick={() => turnTo(back)}
                      variants={{ in: cardMotion.in(way), on: cardMotion.on(slots.length) }}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="group relative shrink-0 overflow-hidden rounded-[2.25rem] text-left"
                      style={{ marginTop: HEAD, height: room, width: room * 0.6, background: backTone.bg, color: backTone.ink }}
                    >
                      <span aria-hidden className="absolute top-[6%] left-[6%] leading-[0.74]" style={{ fontSize: room * 0.62, fontWeight: 1000, letterSpacing: '-0.07em', fontStretch: dateNumber(back).length > 1 ? '60%' : '120%', color: backTone.num }}>{dateNumber(back)}</span>
                      <span className="loud absolute bottom-7 left-7 flex items-center gap-3 text-[30px]">
                        <ArrowLeft size={30} strokeWidth={3.4} className="transition-transform duration-300 ease-pop group-hover:-translate-x-1.5" />
                        {dayName(back, today)}
                      </span>
                    </motion.button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div className={cn('absolute right-10 bottom-9 flex flex-col items-center gap-9 text-day-ink transition duration-300', reading && 'translate-y-24 opacity-0')} inert={reading}>
            <AnimatePresence>
              {ahead !== 0 && (
                <motion.div initial={{ scale: 0.4, opacity: 0, y: 30 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.4, opacity: 0, y: 30 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
                  <GlassButton size="md" onClick={() => turnTo(today)}>Back to today</GlassButton>
                </motion.div>
              )}
            </AnimatePresence>
            <DayDial day={day} today={today} onTurn={turnTo} size={dial} />
          </div>
          <div className={cn('absolute top-6 left-1/2 -translate-x-1/2 transition duration-300', reading && '-translate-y-20 opacity-0')} inert={reading}>
            <GlassTabs options={SCOPES} value={scope} onValueChange={(v: Scope) => set({ scope: v })} aria-label="Whose day" />
          </div>
        </div>
      ) : (
        <>
          <div className="no-bar absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(e) => { const s = e.currentTarget.scrollTop > 40; if (s !== useApp.getState().scrolled) set({ scrolled: s }) }}>
            <div className="relative flex min-h-full flex-col overflow-x-clip px-4 pb-44">
              <div className="absolute top-[92px] right-[-104px] text-day-ink"><DayDial day={day} today={today} onTurn={turnTo} size={196} /></div>
              <div className="flex items-end justify-between gap-4 pt-[calc(64vw*.74+118px)] pb-6">
                <div>{label}<p className="say pt-1 text-[15px] text-day-ink opacity-70">{tally}</p></div>
                {ahead !== 0 && <GlassButton size="md" onClick={() => turnTo(today)}>Today</GlassButton>}
              </div>
              <div className="pb-7"><GlassTabs options={SCOPES} value={scope} onValueChange={(v: Scope) => set({ scope: v })} aria-label="Whose day" /></div>
              <AnimatePresence mode="popLayout" custom={way}>
                {resting && data && (
                  <motion.div key={`${settled}-${scope}`} initial="in" animate="on" exit={{ opacity: 0, y: 30, transition: { duration: 0.12 } }} className="flex flex-col gap-7">
                    {data.posts.length === 0 && <motion.div variants={{ in: { opacity: 0, y: 40 }, on: { opacity: 1, y: 0 } }} className="pt-4"><Nothing day={day} today={today} scope={scope} onWrite={write} /></motion.div>}
                    {data.posts.map((post, i) => {
                      const w = size.width - 32
                      const h = Math.min(w / shapeOf(post), size.height * 0.66)
                      return (
                        <motion.div key={post.id} variants={{ in: { y: 90, scale: 0.9, opacity: 0 }, on: { y: 0, scale: 1, opacity: 1, transition: { type: 'spring', stiffness: 280, damping: 26, delay: Math.min(i, 5) * 0.06 } } }}>
                          {post.sealed ? <div className="flex justify-center pt-4"><Sealed post={post} height={340} /></div> : <Card post={post} height={h} width={w} />}
                        </motion.div>
                      )
                    })}
                    {data.posts.length > 0 && data.more && <GlassButton size="lg" className="self-center" onClick={() => more.current()}>More from this day</GlassButton>}
                    {data.posts.length > 0 && !data.more && ahead <= 0 && (
                      <button type="button" onClick={() => turnTo(back)} className="relative h-40 overflow-hidden rounded-[2.25rem] text-left" style={{ background: backTone.bg, color: backTone.ink }}>
                        <span aria-hidden className="absolute -top-2 right-3 leading-none" style={{ fontSize: 190, fontWeight: 1000, letterSpacing: '-0.07em', color: backTone.num }}>{dateNumber(back)}</span>
                        <span className="loud absolute bottom-6 left-6 flex items-center gap-2.5 text-[26px]"><ArrowLeft size={26} strokeWidth={3.4} />{dayName(back, today)}</span>
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </>
      )}
      {isPending && resting && <span className="sr-only" role="status">Loading</span>}
      <h1 className="sr-only" aria-live="polite">{`${cap(weekday(settled))} ${dateNumber(settled)} ${cap(month(settled))}`}</h1>
    </section>
  )
}
