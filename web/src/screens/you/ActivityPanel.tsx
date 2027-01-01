import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect } from 'react'
import { STICKERS, type StickerId } from '@shared/stickers'
import type { Activity } from '@shared/types'
import { activityLine, activityLink } from '@/app/announce'
import { setMe } from '@/app/useMe'
import { GlassButton } from '@/components/liquid-glass'
import { api, keys } from '@/lib/api'
import { cn } from '@/lib/cn'
import { ago } from '@/lib/time'
import { Befriend } from '@/ui/Befriend'
import { Face } from '@/ui/Face'
import { StickerArt } from '@/ui/StickerArt'

const isSticker = (s: string): s is StickerId => (STICKERS as readonly string[]).includes(s)

function Row({ a, i }: { a: Activity; i: number }) {
  const go = useNavigate()
  return (
    <motion.li initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 28, delay: Math.min(i, 9) * 0.03 }} className={cn('flex items-center gap-3.5 rounded-[1.6rem] px-3 py-3', !a.read && 'bg-soft')}>
      <button type="button" onClick={() => go({ to: activityLink(a) })} className="group flex min-w-0 flex-1 items-center gap-3.5 text-left">
        <span className="transition-transform duration-300 ease-pop group-hover:-rotate-8">{a.person ? <Face face={a.person.face} photo={a.person.photo} size={52} mood={a.kind === 'boop' ? 'boop' : undefined} /> : <span className="grid size-[52px] place-items-center"><StickerArt id="party" size={52} /></span>}</span>
        <span className="min-w-0 flex-1 text-[16px] leading-snug">
          <span className="loud text-[16px]">{a.person?.name ?? '2027'}</span>{' '}
          <span className={cn(a.kind === 'comment' && 'text-quiet')}>{a.kind === 'comment' ? `“${a.detail}”` : activityLine(a)}</span>
          <span className="text-quiet"> {ago(a.createdAt)}</span>
        </span>
      </button>
      {a.kind === 'sticker' && isSticker(a.detail) && <StickerArt id={a.detail} size={54} className="-rotate-6" />}
      {a.kind === 'friend_ask' && a.person && <Befriend person={a.person} relation="asks" size="md" />}
    </motion.li>
  )
}

export function ActivityPanel() {
  const go = useNavigate()
  const { data } = useQuery({ queryKey: keys.activity, queryFn: api.activity })
  useEffect(() => {
    if (!data?.some((a) => !a.read)) return
    void api.activityRead()
    setMe((me) => ({ ...me, unread: { ...me.unread, activity: 0 } }))
  }, [data])
  const close = () => go({ to: '/' })
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  return (
    <div className="absolute inset-0 z-40">
      <motion.button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="absolute inset-0 cursor-default bg-black/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.aside role="dialog" aria-label="Activity" initial={{ x: '110%' }} animate={{ x: 0 }} exit={{ x: '110%', transition: { duration: 0.2, ease: [0.5, 0, 0.8, 0.4] } }} transition={{ type: 'spring', stiffness: 330, damping: 32 }} className="absolute inset-y-3 right-3 flex w-[min(440px,calc(100vw-24px))] flex-col overflow-hidden rounded-[2.25rem] bg-paper text-ink">
        <header className="flex items-center justify-between px-6 pt-6 pb-4">
          <h1 className="shout text-[40px]">Activity</h1>
          <GlassButton size="lg" className="w-12 !px-0" aria-label="Close" icon={<X strokeWidth={3.2} />} onClick={close} />
        </header>
        <ul className="no-bar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-6">
          {data?.map((a, i) => <Row key={a.id} a={a} i={i} />)}
          {data?.length === 0 && <li className="loud px-3 pt-4 text-[28px]">All quiet. Go boop somebody</li>}
        </ul>
      </motion.aside>
    </div>
  )
}
