import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowUp, Ellipsis, Flag, Globe, Link2, Lock, Trash2, X } from 'lucide-react'
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, usePresence, useReducedMotionConfig } from 'motion/react'
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { toneOf } from '@shared/days'
import type { Comment, Post } from '@shared/types'
import { announce } from '@/app/announce'
import { useApp } from '@/app/store'
import { useMaybeMe } from '@/app/useMe'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { api, keys, queries, Refused } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useSize, useWide } from '@/lib/hooks'
import { buzz, sound } from '@/lib/sound'
import { ago, clock, dayName } from '@/lib/time'
import { ReportDialog } from '@/ui/ReportDialog'
import { Face } from '@/ui/Face'
import { opened } from '../day/origin'
import { Capsule } from '../day/Capsule'
import { PostFace, shapeOf, Stickers } from '../day/PostCard'
import { peel, stick } from '../day/stick'
import { StickerSheet } from '../day/StickerTray'

const fly = { type: 'spring', stiffness: 330, damping: 31, mass: 0.9 } as const

/** The card, lifted off the day and set down here; on the way out it goes back to where it was. */
function Flyer({ post, children, width, height }: { post: Post; children: ReactNode; width: number; height: number }) {
  const [present, leave] = usePresence()
  const box = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const scale = useMotionValue(1)
  const opacity = useMotionValue(1)
  const landed = useRef(false)
  const calm = useReducedMotionConfig()
  useLayoutEffect(() => {
    if (landed.current || !width || !box.current) return
    landed.current = true
    const from = opened.now().rect
    opened.show(post.id)
    const to = box.current.getBoundingClientRect()
    const all = from
      ? [[x, from.left - to.left], [y, from.top - to.top], [scale, from.width / to.width]] as const
      : [[y, 60], [scale, 0.86], [opacity, 0]] as const
    for (const [value, start] of all) {
      value.set(start)
      animate(value, value === scale || value === opacity ? 1 : 0, fly)
    }
  }, [width, post.id, x, y, scale, opacity])
  useEffect(() => {
    if (present) return
    const home = opened.home(post.id)
    const here = box.current!.getBoundingClientRect()
    const done = () => (opened.done(), leave())
    // Whatever becomes of the flight, the post is out of the way when it should have landed.
    const late = setTimeout(done, calm ? 160 : 900)
    if (calm) {
      animate(opacity, 0, { duration: 0.14 })
      return () => clearTimeout(late)
    }
    if (!home || home.right < -40 || home.left > innerWidth + 40) {
      void Promise.all([animate(y, 80, { duration: 0.18 }), animate(opacity, 0, { duration: 0.18 })]).then(done)
      return () => clearTimeout(late)
    }
    const s = scale.get()
    void Promise.all([animate(x, x.get() + home.left - here.left, fly), animate(y, y.get() + home.top - here.top, fly), animate(scale, (home.width / here.width) * s, fly)]).then(done)
    return () => clearTimeout(late)
  }, [present, leave, calm, post.id, x, y, scale, opacity])
  return (
    <motion.div ref={box} className="relative z-20 shrink-0 origin-top-left" style={{ x, y, scale, opacity, width, height }}>
      {children}
    </motion.div>
  )
}

const pop = { initial: { opacity: 0, y: 24, scale: 0.9 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, scale: 0.8, transition: { duration: 0.14 } } }

function Said({ comment, mine, onDrop }: { comment: Comment; mine: boolean; onDrop: () => void }) {
  return (
    <motion.li layout="position" {...pop} style={{ originX: 0, originY: 1 }} transition={{ type: 'spring', stiffness: 480, damping: 28 }} className="group flex items-end gap-2.5">
      <Link to="/u/$username" params={{ username: comment.author.username }} aria-label={comment.author.name} className="transition-transform hover:-translate-y-1 hover:-rotate-6">
        <Face face={comment.author.face} photo={comment.author.photo} size={42} />
      </Link>
      <div className="max-w-[calc(100%-96px)] rounded-[1.4rem] rounded-bl-md bg-white px-4 py-2.5 text-[#0c0c0e]">
        <p className="text-[13px] opacity-55">{comment.author.name}<span className="ml-1.5">{ago(comment.createdAt)}</span></p>
        <p className="text-[16px] leading-snug break-words whitespace-pre-wrap">{comment.body}</p>
      </div>
      {mine && (
        <button type="button" onClick={onDrop} aria-label="Delete comment" className="mb-2 grid size-7 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-70 hover:opacity-100 focus-visible:opacity-100 max-[900px]:opacity-50">
          <X size={16} strokeWidth={3} />
        </button>
      )}
    </motion.li>
  )
}

export function PostScreen({ id }: { id: string }) {
  const me = useMaybeMe()
  const go = useNavigate()
  const wide = useWide()
  const present = useIsPresent()
  const stage = useRef<HTMLDivElement>(null)
  const size = useSize(stage)
  const [text, setText] = useState('')
  const [sheet, setSheet] = useState(false)
  const [reporting, setReporting] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const { data: post, error } = useQuery({
    queryKey: keys.post(id),
    queryFn: () => api.post(id),
    initialData: () => queries.getQueriesData<{ posts: Post[] }>({ queryKey: ['day'] }).flatMap(([, page]) => page?.posts ?? []).find((p) => p.id === id),
    initialDataUpdatedAt: 0,
  })
  const canSee = Boolean(me && post && !post.sealed)
  const { data: comments } = useQuery({ queryKey: keys.comments(id), queryFn: () => api.comments(id), enabled: canSee })
  const day = post?.day
  useEffect(() => {
    // Arriving by link: the day behind it should be the right one.
    if (day && useApp.getState().day !== day) useApp.getState().turnTo(day)
  }, [day])

  const close = () => go({ to: '/' })
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && present && [...document.querySelectorAll('[role=menu], [role=alertdialog], [role=dialog]')].every((d) => d === stage.current) && close()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const say = useMutation({
    mutationFn: () => api.comment(id, text),
    onSuccess: (comment) => {
      setText('')
      sound.send()
      queries.setQueryData<Comment[]>(keys.comments(id), (list) => (list?.some((c) => c.id === comment.id) ? list : [...(list ?? []), comment]))
      void queries.invalidateQueries({ queryKey: keys.post(id) })
    },
    onError: announce.oops,
  })
  const drop = async () => {
    try {
      await api.unpublish(id)
      void queries.invalidateQueries({ queryKey: ['day'] })
      void queries.invalidateQueries({ queryKey: ['profile'] })
      close()
    } catch (e) {
      announce.oops(e)
    }
  }
  const unsay = (c: Comment) => {
    queries.setQueryData<Comment[]>(keys.comments(id), (list) => list?.filter((x) => x.id !== c.id))
    void api.uncomment(c.id).catch(announce.oops)
  }
  const many = comments?.length ?? 0
  useEffect(() => {
    // Only the list itself: scrollIntoView would drag the whole screen along.
    const list = end.current?.closest('[data-talk]')
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }, [many])

  const box = useMemo(() => {
    if (!post || !size.width) return { width: 0, height: 0 }
    const shape = post.sealed ? 0.46 : shapeOf(post)
    const roomW = wide ? size.width - 96 - 420 - 56 : size.width - 32
    const roomH = wide ? size.height - 84 - (me ? 138 : 40) - 20 : size.height * 0.62
    const height = Math.min(roomH, roomW / shape)
    return { width: height * shape, height }
  }, [post, size, wide, me])

  const mine = post && me && (post.author.id === me.id || me.role === 'admin')
  const who = post && (
    <motion.header initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ ...fly, delay: 0.05 }} className="flex items-center gap-3.5">
      <Link to="/u/$username" params={{ username: post.author.username }} aria-label={post.author.name} className="transition-transform duration-300 ease-pop hover:-rotate-8 hover:scale-105">
        <Face face={post.author.face} photo={post.author.photo} size={wide ? 74 : 56} looks on={toneOf(post.day).name} />
      </Link>
      <div className="min-w-0">
        <p className="loud truncate text-[clamp(22px,2vw,30px)]">{post.author.name}</p>
        <p className="say flex items-center gap-1.5 pt-1 text-[15px] opacity-70">
          {post.sealed ? `Sealed ${ago(post.createdAt)} ago` : `${dayName(post.day)}, ${clock(post.createdAt)}`}
          {post.audience === 'everyone' ? <Globe size={14} strokeWidth={2.8} aria-label="Everyone can see this" /> : <Lock size={13} strokeWidth={3} aria-label="Only friends can see this" />}
        </p>
      </div>
    </motion.header>
  )
  const words = post && !post.sealed && (post.kind === 'photo' ? post.body : '')
  const talk = canSee && (
    <ul className="flex flex-col gap-3">
      <AnimatePresence initial={false} mode="popLayout">
        {comments?.map((c) => <Said key={c.id} comment={c} mine={c.author.id === me!.id || post!.author.id === me!.id} onDrop={() => unsay(c)} />)}
      </AnimatePresence>
      {comments?.length === 0 && <li className="say text-[16px] opacity-70">No comments yet. Stickers count as talking, though.</li>}
      <div ref={end} />
    </ul>
  )
  const reply = canSee ? (
    <form className="flex items-center gap-2.5" onSubmit={(e) => (e.preventDefault(), text.trim() && !say.isPending && say.mutate())}>
      <GlassInput size="lg" value={text} onValueChange={(v) => setText(v)} maxLength={500} placeholder={`Say something to ${post!.author.id === me!.id ? 'everyone' : post!.author.name.split(' ')[0]}`} aria-label="Comment" clearable={false} className="w-full min-w-0 flex-1" inputClassName="text-[#0c0c0e] placeholder:text-[#0c0c0e] placeholder:opacity-55" />
      <GlassButton type="submit" size="lg" material="tinted" className="w-12 bg-day-ink !px-0 text-day" aria-label="Send" icon={<ArrowUp strokeWidth={3.4} />} disabled={!text.trim()} />
    </form>
  ) : !me ? (
    <GlassButton size="lg" material="tinted" asChild className="bg-day-ink text-day"><Link to="/join">Join to reply</Link></GlassButton>
  ) : null

  return (
    <div ref={stage} className={cn('absolute inset-0 z-40 text-day-ink', !present && 'pointer-events-none')} role="dialog" aria-label={post ? `Post by ${post.author.name}` : 'Post'}>
      <motion.div aria-hidden className="absolute inset-0 bg-day" initial={{ opacity: 0 }} animate={{ opacity: present ? (wide ? 0.62 : 0.97) : 0 }} transition={{ duration: 0.25 }} />
      {error && !post && (
        <div className="absolute inset-0 grid place-items-center p-8 text-center">
          <div className="flex flex-col items-center gap-6">
            <p className="loud max-w-[14ch] text-[44px]">{error instanceof Refused ? error.message : 'That didn’t load'}</p>
            <GlassButton size="lg" onClick={close}>Back to the day</GlassButton>
          </div>
        </div>
      )}
      {post && (
        <div className={cn('relative flex h-full', wide ? 'gap-14 px-12 pt-[84px] pb-5' : 'no-bar flex-col overflow-y-auto px-4 pt-20 pb-28')}>
          <div className={cn('flex min-w-0 flex-col', wide ? 'flex-1 items-center justify-start' : 'shrink-0 items-center')}>
            <div className={cn('flex items-center justify-center', wide && 'min-h-0 flex-1')}>
              <Flyer post={post} {...box}>
                {post.sealed ? <Capsule post={post} height={box.height} /> : (
                  <PostFace post={post} big>
                    <Stickers post={post} size={Math.max(74, Math.min(124, box.height * 0.2))} />
                    <MyStickers post={post} meId={me?.id} />
                  </PostFace>
                )}
              </Flyer>
            </div>
            {wide && canSee && (
              <motion.div initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} transition={{ ...fly, delay: 0.08 }} className="z-30 w-full max-w-[760px] shrink-0 pt-5">
                <GlassCard className="rounded-[2rem] py-3">
                  <StickerSheet className="no-bar flex gap-3 overflow-x-auto px-5 py-1.5" size={64} onTap={(s) => stick(post, s, 0.2 + Math.random() * 0.6, 0.2 + Math.random() * 0.6)} />
                </GlassCard>
              </motion.div>
            )}
          </div>
          <motion.aside exit={{ opacity: 0, x: 60 }} className={cn('flex min-h-0 flex-col', wide ? 'w-[420px] shrink-0 pb-3' : 'gap-5 pt-6')}>
            {who}
            {words && <p className={cn('loud text-[clamp(24px,2.1vw,32px)] leading-[1.08] break-words whitespace-pre-wrap', wide && 'pt-6')}>{words}</p>}
            {post.place && <p className={cn('say text-[16px] opacity-75', wide && 'pt-3')}>{post.place.name}</p>}
            {post.sealed && (
              <div className={cn(wide && 'pt-8')}>
                <p className="loud text-[40px] leading-[1.02]">Opens {dayName(post.day) === 'Tomorrow' ? 'tomorrow' : dayName(post.day)} at {clock(post.opensAt!)}</p>
                <p className="say pt-4 text-[17px] opacity-75">{post.author.id === me?.id ? 'You sealed this. Even you have to wait.' : `Whatever ${post.author.name} put in here, nobody can peek before then.`}</p>
              </div>
            )}
            <div {...(wide ? { 'data-talk': '' } : {})} className={cn(wide && 'no-bar mt-6 min-h-0 flex-1 overflow-y-auto pb-4')}>{talk}</div>
            {wide && reply}
          </motion.aside>
        </div>
      )}
      {!wide && post && present && (
        <div className="absolute inset-x-0 bottom-0 z-40 flex flex-col gap-2.5 px-3 pb-[max(14px,env(safe-area-inset-bottom))]">
          <AnimatePresence>
            {sheet && (
              <motion.div initial={{ y: 60, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 60, opacity: 0, scale: 0.9 }}>
                <GlassCard className="rounded-[2rem] py-3"><StickerSheet className="no-bar flex gap-3 overflow-x-auto px-4 py-1" size={66} onTap={(s) => stick(post, s, 0.2 + Math.random() * 0.6, 0.2 + Math.random() * 0.6)} /></GlassCard>
              </motion.div>
            )}
          </AnimatePresence>
          {reply}
        </div>
      )}
      <div className={cn('absolute inset-x-0 top-0 z-40 flex justify-between gap-2.5 px-4 pt-5 transition-opacity duration-150 min-[900px]:px-8 min-[900px]:pt-6', !present && 'opacity-0')}>
        <GlassButton size="md" className="w-10 !px-0" aria-label="Close" icon={<X strokeWidth={3.2} />} onClick={close} />
        <div className="flex gap-2.5">
          {!wide && canSee && <GlassButton size="md" onClick={() => setSheet((s) => !s)} aria-expanded={sheet}>Stickers</GlassButton>}
          {post && me && (
            <GlassDropdownMenu>
              <GlassDropdownMenuTrigger className="size-10" aria-label="More"><Ellipsis strokeWidth={3} /></GlassDropdownMenuTrigger>
              <GlassDropdownMenuContent>
                <GlassDropdownMenuItem onSelect={() => void navigator.clipboard.writeText(`${location.origin}/p/${id}`).then(() => announce.done('Link copied', post.audience === 'friends' ? 'Only your friends can open it.' : undefined))}><Link2 />Copy link</GlassDropdownMenuItem>
                {post.author.id !== me.id && <GlassDropdownMenuItem onSelect={() => setReporting(true)}><Flag />Report</GlassDropdownMenuItem>}
                {mine && <GlassDropdownMenuItem onSelect={() => void drop()}><Trash2 />Delete</GlassDropdownMenuItem>}
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          )}
        </div>
      </div>
      {post && <ReportDialog open={reporting} onOpenChange={setReporting} about={{ postId: post.id }} />}
    </div>
  )
}

/** Yours can be peeled back off; on your own post, so can anybody’s. */
function MyStickers({ post, meId }: { post: Post; meId?: string }) {
  if (!meId) return null
  return (
    <div className="pointer-events-none absolute inset-0">
      {post.stickers.filter((s) => s.by.id === meId || post.author.id === meId).map((s) => (
        <button
          key={s.id}
          type="button"
          aria-label={`Peel off ${s.by.id === meId ? 'your' : `${s.by.name}’s`} sticker`}
          title={s.by.id === meId ? 'Peel it off' : s.by.name}
          className="group pointer-events-auto absolute size-20 -translate-1/2 rounded-full"
          style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
          onClick={(e) => (e.stopPropagation(), buzz(), void peel(post, s.id))}
        >
          <span className="absolute -top-1 -right-1 grid size-6 scale-0 place-items-center rounded-full bg-black text-white transition-transform duration-200 ease-pop group-hover:scale-100 group-focus-visible:scale-100"><X size={13} strokeWidth={4} /></span>
        </button>
      ))}
    </div>
  )
}
