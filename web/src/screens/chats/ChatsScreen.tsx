import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { BellOff, SquarePen } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { toneByName } from '@shared/days'
import type { Chat, MessageKind, Person } from '@shared/types'
import { announce } from '@/app/announce'
import { useApp } from '@/app/store'
import { useMe } from '@/app/useMe'
import { GlassButton } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { api, keys, queries } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useWide } from '@/lib/hooks'
import { sound } from '@/lib/sound'
import { ago } from '@/lib/time'
import { Face } from '@/ui/Face'
import { Thread } from './Thread'

export const chatTitle = (chat: Chat, meId: string) => chat.title || chat.people.filter((p) => p.id !== meId).map((p) => (chat.group ? p.name.split(' ')[0] : p.name)).join(', ') || 'Just you'
export const others = (chat: Chat, meId: string) => chat.people.filter((p) => p.id !== meId)
const KIND: Partial<Record<MessageKind, string>> = { photo: 'a photo', voice: 'a voice note', post: 'a post', boop: 'a boop' }

export function Huddle({ people, size }: { people: Person[]; size: number }) {
  const [a, b, c] = people
  if (!a) return <span style={{ width: size, height: size }} />
  if (!b) return <Face face={a.face} photo={a.photo} size={size} />
  const s = size * 0.62
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: size, height: size }}>
      <span className="absolute top-0 left-0"><Face face={a.face} photo={a.photo} size={s} /></span>
      {c && <span className="absolute top-[8%] right-[-4%]"><Face face={c.face} photo={c.photo} size={s * 0.72} /></span>}
      <span className="absolute right-0 bottom-0"><Face face={b.face} photo={b.photo} size={s} /></span>
    </span>
  )
}

/** Chooses friends, for a new chat or to bring into an old one. */
export function PickPeople({ open, onOpenChange, title, done, without = [], onPick }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; done: string; without?: string[]; onPick: (ids: string[]) => void }) {
  const { data: friends } = useQuery({ queryKey: keys.friends, queryFn: api.friends, enabled: open })
  const [picked, setPicked] = useState<string[]>([])
  const list = friends?.filter((f) => !without.includes(f.id))
  return (
    <GlassDialog open={open} onOpenChange={(o) => (setPicked([]), onOpenChange(o))}>
      <GlassDialogContent className="w-[min(94vw,520px)]">
        <GlassDialogTitle>{title}</GlassDialogTitle>
        <div className="no-bar grid max-h-[50vh] grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2 overflow-y-auto py-5">
          {list?.map((f) => {
            const on = picked.includes(f.id)
            return (
              <button key={f.id} type="button" aria-pressed={on} onClick={() => (sound.pop(), setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id])))} className={cn('flex flex-col items-center gap-2 rounded-3xl px-1 pt-5 pb-3 transition-[background-color,scale] duration-200 ease-pop active:scale-90', on && 'bg-ink text-paper')}>
                <Face face={f.face} photo={f.photo} size={58} mood={on ? 'glee' : undefined} />
                <span className="say w-full truncate text-[14px]">{f.name.split(' ')[0]}</span>
              </button>
            )
          })}
          {list?.length === 0 && <p className="say col-span-full text-center text-[16px] opacity-60">Nobody left to add. Find more friends first.</p>}
        </div>
        <GlassDialogFooter>
          <GlassDialogClose variant="quiet">Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" disabled={!picked.length} onClick={() => onPick(picked)}>{done}</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

function Row({ chat, meId, on }: { chat: Chat; meId: string; on: boolean }) {
  const typing = useApp((s) => Object.keys(s.typing[chat.id] ?? {}).length > 0)
  const online = useApp((s) => s.online)
  const them = others(chat, meId)
  const last = chat.last
  const who = last?.authorId === meId ? 'You: ' : chat.group && last ? `${chat.people.find((p) => p.id === last.authorId)?.name.split(' ')[0] ?? 'Someone'}: ` : ''
  return (
    <Link to="/chats/$id" params={{ id: chat.id }} className={cn('group flex items-center gap-4 rounded-[1.75rem] px-3.5 py-3 transition-colors duration-200', on ? 'bg-soft' : 'hover:bg-softer')}>
      <span className="relative transition-transform duration-300 ease-pop group-hover:-translate-y-1 group-hover:-rotate-6">
        <Huddle people={them} size={60} />
        {!chat.group && them[0] && online.has(them[0].id) && <span className="absolute right-0 bottom-0 size-4 rounded-full border-[3px] border-paper bg-[#14b55f]" aria-label="online" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="loud min-w-0 flex-1 truncate text-[18px]">{chatTitle(chat, meId)}</span>
          {chat.muted && <BellOff size={14} strokeWidth={2.8} className="opacity-50" aria-label="Muted" />}
          {last && <span className="text-[14px] text-quiet">{ago(last.at)}</span>}
        </span>
        <span className="flex items-center gap-2 pt-1">
          <span className={cn('min-w-0 flex-1 truncate text-[16px]', chat.unread ? 'text-ink' : 'text-quiet')}>{typing ? 'typing…' : last ? `${who}${last.body || KIND[last.kind] || ''}` : 'Say hi'}</span>
          {chat.unread > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid h-6 min-w-6 place-items-center rounded-full bg-[#ff2e44] px-1.5 text-[13px] font-extrabold text-white">{chat.unread}</motion.span>}
        </span>
      </span>
    </Link>
  )
}

export function ChatsScreen() {
  const me = useMe()
  const wide = useWide()
  const go = useNavigate()
  const { id } = useParams({ strict: false }) as { id?: string }
  const { data: chats } = useQuery({ queryKey: keys.chats, queryFn: api.chats })
  const [starting, setStarting] = useState(false)
  const chat = chats?.find((c) => c.id === id)
  const start = (people: string[]) =>
    api.openChat(people).then((c) => (void queries.invalidateQueries({ queryKey: keys.chats }), go({ to: '/chats/$id', params: { id: c.id } })), announce.oops)
  const tone = toneByName(chat && !chat.group ? others(chat, me.id)[0]?.face.color : 'cobalt')
  return (
    <div className="absolute inset-0 flex">
      <div aria-hidden className="absolute inset-0 -z-10 bg-paper" />
      {(wide || !id) && (
        <aside className={cn('flex h-full flex-col', wide ? 'w-[420px] shrink-0' : 'w-full')}>
          <div className="flex items-center justify-between px-6 pt-7 pb-5">
            <h1 className="shout text-[52px]">Chats</h1>
            <GlassButton size="lg" className="w-12 !px-0" aria-label="New chat" icon={<SquarePen strokeWidth={2.7} />} onClick={() => setStarting(true)} />
          </div>
          <div className="no-bar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-32">
            {chats?.map((c) => <Row key={c.id} chat={c} meId={me.id} on={c.id === id} />)}
            {chats?.length === 0 && (
              <div className="flex flex-col items-start gap-5 px-3 pt-6">
                <p className="loud text-[30px]">It’s quiet in here. Too quiet</p>
                <GlassButton size="lg" material="tinted" className="bg-ink text-paper" onClick={() => setStarting(true)}>Start a chat</GlassButton>
              </div>
            )}
          </div>
        </aside>
      )}
      {id ? (
        <Thread key={id} id={id} chat={chat} tone={tone} />
      ) : wide ? (
        <div className="relative m-3 ml-0 flex flex-1 flex-col items-center justify-center gap-8 overflow-hidden rounded-[2.25rem] bg-softer">
          <div className="flex items-end -space-x-5">
            {chats?.flatMap((c) => (c.group ? [] : others(c, me.id))).slice(0, 5).map((p, i) => (
              <motion.span key={p.id} initial={{ y: 120, scale: 0.5 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 15, delay: i * 0.06 }}><Face face={p.face} photo={p.photo} size={[96, 126, 150, 120, 100][i]} looks /></motion.span>
            ))}
          </div>
          <p className="loud text-[34px]">They’re all waiting on you</p>
        </div>
      ) : null}
      <PickPeople open={starting} onOpenChange={setStarting} title="Who’s in?" done="Start" onPick={start} />
    </div>
  )
}
