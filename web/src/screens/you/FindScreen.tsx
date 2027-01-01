import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Link2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { toneOf } from '@shared/days'
import { announce } from '@/app/announce'
import { useApp } from '@/app/store'
import { useMe } from '@/app/useMe'
import { GlassButton } from '@/components/liquid-glass'
import { api, keys, type Related } from '@/lib/api'
import { useSettled, useWide } from '@/lib/hooks'
import { dayName } from '@/lib/time'
import { Befriend } from '@/ui/Befriend'
import { Face } from '@/ui/Face'
import { PostFace, shapeOf } from '../day/PostCard'

function Someone({ person, i, on }: { person: Related; i: number; on: string }) {
  return (
    <motion.li layout initial={{ scale: 0.5, opacity: 0, y: 40 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 22, delay: Math.min(i, 10) * 0.025 }} className="flex w-[148px] flex-col items-center gap-1 text-center">
      <Link to="/u/$username" params={{ username: person.username }} className="transition-transform duration-300 ease-pop hover:-translate-y-2 hover:rotate-3"><Face face={person.face} photo={person.photo} size={112} looks on={on} /></Link>
      <p className="loud w-full truncate pt-3 text-[19px]">{person.name}</p>
      <p className="say w-full truncate pb-3 text-[14px] opacity-70">@{person.username}</p>
      <Befriend person={person} relation={person.relation} size="md" />
    </motion.li>
  )
}

/** Looking for somebody is the whole screen: one line, as big as it goes. */
export function FindScreen() {
  const me = useMe()
  const go = useNavigate()
  const wide = useWide()
  const day = useApp((s) => s.day)
  const [q, setQ] = useState('')
  const settled = useSettled(q.trim(), 180)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const { data: asks } = useQuery({ queryKey: keys.asks, queryFn: api.asks })
  const { data: people } = useQuery({ queryKey: ['people', settled], queryFn: ({ signal }) => api.people(settled, signal), placeholderData: (old) => old })
  const { data: posts } = useQuery({ queryKey: ['search', settled], queryFn: ({ signal }) => api.search(settled, signal), enabled: settled.length > 1 })
  const close = () => go({ to: '/' })
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const on = toneOf(day).name
  const waiting = asks?.filter((a) => a.relation === 'asks') ?? []
  const shown = (people ?? []).filter((p) => p.relation !== 'self' && !waiting.some((w) => w.id === p.id))
  return (
    <motion.div role="dialog" aria-label="Find" className="no-bar absolute inset-0 z-40 overflow-y-auto text-day-ink" initial={{ opacity: 0, y: -40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -40, transition: { duration: 0.15 } }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
      <div aria-hidden className="fixed inset-0 -z-10 bg-day" />
      <div className="sticky top-0 z-10 flex items-center gap-4 px-5 pt-5 pb-4 min-[900px]:px-[6vw] min-[900px]:pt-10">
        <div aria-hidden className="absolute inset-0 -z-10 bg-day" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={wide ? 'who or what?' : 'who?'} aria-label="Search people and posts" className="shout min-w-0 flex-1 bg-transparent pb-2 text-[clamp(44px,8vw,124px)] outline-none" autoCapitalize="none" spellCheck={false} />
        <GlassButton size="lg" className="w-12 !px-0" aria-label="Close" icon={<X strokeWidth={3.2} />} onClick={close} />
      </div>
      <div className="flex flex-col gap-12 px-5 pb-20 min-[900px]:px-[6vw]">
        {!settled && waiting.length > 0 && (
          <section>
            <h2 className="loud pb-6 text-[28px]">Knocking</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-8"><AnimatePresence mode="popLayout">{waiting.map((p, i) => <Someone key={p.id} person={p} i={i} on={on} />)}</AnimatePresence></ul>
          </section>
        )}
        {shown.length > 0 && (
          <section>
            <h2 className="loud pb-6 text-[28px]">{settled ? 'People' : 'People around here'}</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-8"><AnimatePresence mode="popLayout">{shown.map((p, i) => <Someone key={p.id} person={p} i={i} on={on} />)}</AnimatePresence></ul>
          </section>
        )}
        {settled.length > 1 && posts && posts.length > 0 && (
          <section>
            <h2 className="loud pb-6 text-[28px]">Posts</h2>
            <div className="flex flex-wrap gap-5">
              {posts.map((p) => (
                <Link key={p.id} to="/p/$id" params={{ id: p.id }} className="block transition-transform duration-300 ease-pop hover:-translate-y-1.5" style={{ width: 220 * shapeOf(p) }}>
                  <div style={{ height: 220 }}><PostFace post={p} /></div>
                  <p className="say truncate pt-2.5 text-[15px]">{p.author.name}, {dayName(p.day)}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
        {settled && people && shown.length === 0 && !posts?.length && <p className="loud text-[34px]">Nobody, and nothing. Try another spelling</p>}
        {!settled && (
          <div className="flex flex-col items-start gap-5">
            <p className="loud max-w-[18ch] text-[34px]">Know someone who should be here?</p>
            <GlassButton size="lg" material="tinted" className="bg-day-ink text-day" icon={<Link2 strokeWidth={3} />} iconPosition="start" onClick={() => void navigator.clipboard.writeText(`${location.origin}/u/${me.username}`).then(() => announce.done('Your link is copied', 'Send it to somebody good.'))}>Copy your link</GlassButton>
          </div>
        )}
      </div>
    </motion.div>
  )
}
