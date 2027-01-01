import { Pause, Play } from 'lucide-react'
import { motion } from 'motion/react'
import { type CSSProperties, memo, type MouseEvent, type ReactNode, useRef, useState } from 'react'
import { type Tone, toneByName, toneOf } from '@shared/days'
import type { Post } from '@shared/types'
import { announce } from '@/app/announce'
import { patchPost } from '@/app/live'
import { useApp } from '@/app/store'
import { api, small } from '@/lib/api'
import { cn } from '@/lib/cn'
import { buzz, sound } from '@/lib/sound'
import { count } from '@/lib/time'
import { FitText } from '@/ui/FitText'
import { StickerArt } from '@/ui/StickerArt'
import { Bars, useVoice } from '@/ui/Wave'
import { isFresh, stick, stickerKey, useHeld } from './stick'

/** How wide a post wants to be for its height. */
export function shapeOf(post: Pick<Post, 'kind' | 'media' | 'body'>) {
  const [first] = post.media
  if (post.kind === 'photo' && first?.width && first.height) return Math.min(1.5, Math.max(0.68, first.width / first.height))
  if (post.kind === 'voice') return 1.28
  if (post.kind === 'poll') return 0.86
  return post.body.length > 70 ? 1.06 : 0.92
}

export async function vote(post: Post, choice: number) {
  if (!post.poll || post.poll.mine === choice) return
  const was = post.poll
  const options = was.options.map((o, i) => ({ ...o, votes: o.votes + (i === choice ? 1 : 0) - (i === was.mine ? 1 : 0) }))
  patchPost(post.id, (p) => ({ ...p, poll: { options, total: was.total + (was.mine === null ? 1 : 0), mine: choice } }))
  sound.pop()
  buzz()
  try {
    const now = await api.vote(post.id, choice)
    patchPost(post.id, (p) => ({ ...p, poll: now.poll }))
  } catch (error) {
    patchPost(post.id, (p) => ({ ...p, poll: was }))
    announce.oops(error)
  }
}

function Poll({ post, big }: { post: Post; big?: boolean }) {
  const poll = post.poll!
  const open = poll.mine !== null
  const top = Math.max(...poll.options.map((o) => o.votes))
  return (
    <div className="flex h-full flex-col gap-[4%] p-[7%]">
      <FitText max={big ? 64 : 44} className="loud">{post.body}</FitText>
      <div className="flex shrink-0 flex-col gap-2">
        {poll.options.map((option, i) => {
          const share = poll.total ? option.votes / poll.total : 0
          return (
            <button
              key={i}
              type="button"
              aria-pressed={poll.mine === i}
              onClick={(e) => (e.stopPropagation(), void vote(post, i))}
              onDoubleClick={(e) => e.stopPropagation()}
              className="group relative flex h-12 items-center overflow-hidden rounded-full px-4.5 text-left text-[15px] transition-transform active:scale-[0.97]"
              style={{ background: 'color-mix(in oklab, var(--tone-ink) 13%, transparent)' }}
            >
              {/* The answer fills like a glass, and slops a little as it settles. */}
              <motion.span aria-hidden className="absolute inset-y-0 left-0 rounded-full" initial={false} animate={{ width: open ? `${Math.max(share * 100, 11)}%` : '0%' }} transition={{ type: 'spring', stiffness: 130, damping: 13, delay: i * 0.05 }} style={{ background: option.votes === top && open ? 'var(--tone-num)' : 'color-mix(in oklab, var(--tone-ink) 16%, transparent)' }} />
              <span className={cn('say relative min-w-0 flex-1 truncate', option.votes === top && open && share > 0.6 && 'text-black')}>{option.text}</span>
              {open && <span className={cn('relative ml-2 text-[14px] tabular-nums', option.votes === top && share > 0.94 && 'text-black')}>{poll.mine === i ? '● ' : ''}{Math.round(share * 100)}%</span>}
            </button>
          )
        })}
      </div>
      {big && <p className="shrink-0 text-[14px] opacity-70">{count(poll.total, 'vote')}{open ? '' : '. Pick one to see how it’s going.'}</p>}
    </div>
  )
}

function Voice({ post }: { post: Post }) {
  const [media] = post.media
  const voice = useVoice(media)
  return (
    <div className="flex h-full flex-col justify-between gap-[3%] p-[7%]">
      {post.body ? <FitText max={46} className="loud max-h-[38%]">{post.body}</FitText> : <span />}
      <div className="h-[36%] shrink-0" style={{ color: 'var(--tone-num)' }}>
        <Bars peaks={media.peaks} at={voice.at} playing={voice.playing} onSeek={voice.seek} count={32} label="Voice" />
      </div>
      <div className="flex shrink-0 items-center justify-between">
        <button type="button" aria-label={voice.playing ? 'Pause' : 'Play'} onClick={(e) => (e.stopPropagation(), voice.toggle())} className="grid size-14 place-items-center rounded-full transition-transform hover:scale-105 active:scale-90" style={{ background: 'var(--tone-ink)', color: 'var(--tone-bg)' }}>
          {voice.playing ? <Pause fill="currentColor" strokeWidth={0} size={24} /> : <Play fill="currentColor" strokeWidth={0} size={24} className="translate-x-0.5" />}
        </button>
        <span className="loud text-[22px] tabular-nums">{Math.ceil(voice.playing || voice.at ? voice.length * (1 - voice.at) : voice.length)}s</span>
      </div>
    </div>
  )
}

/** The pages of a post with more than one photo, turned by hand. */
function Photos({ post, big, full }: { post: Post; big?: boolean; full?: boolean }) {
  const [at, setAt] = useState(0)
  const rail = useRef<HTMLDivElement>(null)
  return (
    <>
      <div ref={rail} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className={cn('no-bar flex h-full snap-x snap-mandatory overflow-y-hidden', post.media.length > 1 ? 'overflow-x-auto' : 'overflow-hidden')}>
        {post.media.map((m, i) => (
          <img key={m.id} src={full || big ? m.url : small(m.url)} alt={post.body || `Photo by ${post.author.name}`} draggable={false} loading={i ? 'lazy' : 'eager'} decoding="async" className="h-full w-full shrink-0 snap-center object-cover" style={{ background: m.color ?? undefined }} />
        ))}
      </div>
      {post.media.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center gap-1.5">
          {post.media.map((m, i) => <span key={m.id} className="h-2 rounded-full bg-white transition-all duration-300" style={{ width: i === at ? 20 : 8, opacity: i === at ? 1 : 0.55, boxShadow: '0 1px 4px rgb(0 0 0 / .3)' }} />)}
        </div>
      )}
    </>
  )
}

/** Everybody's stickers, where they were stuck. */
export function Stickers({ post, size, onPeel }: { post: Post; size: number; onPeel?: (id: string) => void }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {post.stickers.map((s) => {
        const mine = onPeel
        const Tag = mine ? 'button' : 'span'
        return (
          <motion.span
            key={stickerKey(s.id)}
            className="absolute"
            style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, x: '-50%', y: '-50%' }}
            initial={isFresh(s.id) || isFresh(stickerKey(s.id)) ? { scale: 1.9, rotate: s.turn + 14, opacity: 0.6 } : { scale: 0, rotate: s.turn - 30 }}
            animate={{ scale: s.size, rotate: s.turn, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 620, damping: 19 }}
          >
            <Tag {...(mine ? { type: 'button' as const, 'aria-label': `Peel off ${s.by.name}’s sticker`, title: s.by.name, onClick: (e: MouseEvent) => (e.stopPropagation(), onPeel(s.id)) } : {})} className={cn('block', mine && 'pointer-events-auto transition-transform duration-200 hover:-translate-y-1 hover:rotate-6')}>
              <StickerArt id={s.sticker} size={size} />
            </Tag>
          </motion.span>
        )
      })}
    </div>
  )
}

/** A card in the day's own colour would melt into the page, so it turns its colours round. */
export const standOut = (tone: Tone, day: string): Tone => (toneOf(day).name === tone.name ? { ...tone, bg: tone.num, num: tone.bg, ink: '#0c0c0e' } : tone)

/** What was posted, and nothing around it. */
export const PostFace = memo(function PostFace({ post, big, className, style, children }: { post: Post; big?: boolean; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const tone = standOut(toneByName(post.tone), post.day)
  const over = useHeld((h) => h?.over === post.id)
  return (
    <div
      data-sticks={post.id}
      className={cn('relative h-full w-full transition-transform duration-300 ease-pop', over && 'scale-[1.03]', className)}
      style={{ '--tone-bg': tone.bg, '--tone-num': tone.num, '--tone-ink': tone.ink, ...style } as CSSProperties}
    >
      <div className="absolute inset-0 overflow-hidden rounded-[2.25rem]" style={{ background: tone.bg, color: tone.ink }}>
        {post.kind === 'photo' && <Photos post={post} big={big} />}
        {post.kind === 'words' && <div className="flex h-full p-[8%]"><FitText max={big ? 120 : 92} className="loud">{post.body}</FitText></div>}
        {post.kind === 'voice' && <Voice post={post} />}
        {post.kind === 'poll' && <Poll post={post} big={big} />}
      </div>
      {children}
    </div>
  )
})

/** One press opens it, two in a row stick your last sticker where you pressed. */
export function usePress(post: Post, open: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  return {
    onClick: () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(open, 210)
    },
    onDoubleClick: (e: MouseEvent<HTMLElement>) => {
      clearTimeout(timer.current)
      const r = e.currentTarget.getBoundingClientRect()
      void stick(post, useApp.getState().lastSticker, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    },
  }
}
