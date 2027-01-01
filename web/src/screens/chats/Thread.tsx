import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowUp, Ellipsis, ImagePlus, Mic, Reply, Square, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { type ClipboardEvent, type CSSProperties, Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Tone } from '@shared/days'
import type { Chat, Message, MessageKind } from '@shared/types'
import { announce } from '@/app/announce'
import { addMessage, lookAt, tellServer } from '@/app/live'
import { useApp } from '@/app/store'
import { useMe } from '@/app/useMe'
import { GlassButton } from '@/components/liquid-glass'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { api, keys, queries } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useWide } from '@/lib/hooks'
import { useRecorder } from '@/lib/recorder'
import { sound } from '@/lib/sound'
import { ago, cap, clock, dayName, seconds } from '@/lib/time'
import { localDay } from '@shared/days'
import { Face } from '@/ui/Face'
import { VoiceLine } from '@/ui/Wave'
import { PostFace, shapeOf } from '../day/PostCard'
import { chatTitle, Huddle, others, PickPeople } from './ChatsScreen'

const QUICK = ['❤️', '😂', '👀', '🔥', '😭']
const allEmoji = (s: string) => /^(?:\p{RGI_Emoji}\s*){1,4}$/v.test(s)

function Bubble({ m, mine, first, last, chat, onReply }: { m: Message; mine: boolean; first: boolean; last: boolean; chat: Chat; onReply: () => void }) {
  const me = useMe()
  const react = (emoji: string) => (sound.pop(), void api.react(m.id, emoji).catch(announce.oops))
  const big = m.kind === 'text' && !m.replyTo && allEmoji(m.body)
  const shape = (m.media?.width || 4) / (m.media?.height || 3)
  const bare = big || m.kind === 'photo' || m.kind === 'post'
  return (
    <motion.li
      layout="position"
      initial={m.id.startsWith('temp-') || Date.now() - Date.parse(m.createdAt) < 4000 ? { opacity: 0, scale: 0.5, y: 34 } : false}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      style={{ originX: mine ? 1 : 0, originY: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 27 }}
      className={cn('group/msg flex items-end gap-2.5', mine && 'flex-row-reverse', first ? 'mt-4' : 'mt-1')}
    >
      {!mine && <span className="w-10 shrink-0">{last && <Link to="/u/$username" params={{ username: m.author.username }} aria-label={m.author.name}><Face face={m.author.face} photo={m.author.photo} size={40} /></Link>}</span>}
      <div className={cn('flex max-w-[min(78%,480px)] flex-col', mine ? 'items-end' : 'items-start')}>
        {chat.group && !mine && first && <span className="say px-3.5 pb-1 text-[14px] opacity-70">{m.author.name}</span>}
        <div
          onDoubleClick={() => !m.removed && react('❤️')}
          className={cn('relative text-[17px] leading-[1.32]', !bare && 'px-4.5 py-2.5', !bare && (mine ? 'bg-[#0c0c0e] text-white' : 'bg-white text-[#0c0c0e]'), m.removed && 'opacity-50')}
          style={{ borderRadius: 24, ...(bare ? {} : mine ? { borderBottomRightRadius: last ? 8 : 24 } : { borderBottomLeftRadius: last ? 8 : 24 }) }}
        >
          {m.replyTo && !m.removed && <div className="mb-1.5 border-l-[3px] border-current/30 pl-2.5 text-[14px] leading-snug opacity-65"><p>{m.replyTo.author}</p><p className="line-clamp-2">{m.replyTo.body || 'a photo'}</p></div>}
          {m.removed ? 'took this back' : big ? <span className="block text-[58px] leading-[1.15] tracking-[0.04em]">{m.body}</span> : m.kind === 'photo' && m.media ? (
            <a href={m.media.url} target="_blank" rel="noreferrer"><img src={m.media.url} alt={`Photo from ${m.author.name}`} className="block max-w-full rounded-[26px] object-cover" style={{ background: m.media.color ?? undefined, aspectRatio: shape, width: 340 * Math.min(shape, 1.4) }} /></a>
          ) : m.kind === 'voice' && m.media ? <VoiceLine media={m.media} /> : m.kind === 'post' ? (
            m.post ? <Link to="/p/$id" params={{ id: m.post.id }} className="block transition-transform hover:scale-[1.02]" style={{ height: 250, width: 250 * shapeOf(m.post), maxWidth: '100%' }}><PostFace post={m.post} /></Link> : <span className="opacity-60">a post you can’t see</span>
          ) : <span className="break-words whitespace-pre-wrap">{m.body}</span>}
          {m.reactions.length > 0 && (
            <span className={cn('absolute -bottom-3.5 flex gap-0.5', mine ? 'right-3' : 'left-3')}>
              {m.reactions.map((r) => (
                <motion.button key={r.emoji} type="button" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }} onClick={() => react(r.emoji)} aria-label={`${r.emoji} ${r.by.length}`} className={cn('flex h-7 items-center gap-1 rounded-full bg-white px-2 text-[15px] text-[#0c0c0e]', r.by.includes(me.id) && 'bg-[#ffe9a8]')} style={{ boxShadow: '0 2px 6px rgb(0 0 0 / .16)' }}>{r.emoji}{r.by.length > 1 && <b className="text-[12px]">{r.by.length}</b>}</motion.button>
              ))}
            </span>
          )}
        </div>
        {m.reactions.length > 0 && <span className="h-3.5" />}
      </div>
      {!m.removed && !m.id.startsWith('temp-') && (
        <span className="mb-1 flex items-center rounded-full bg-white/90 px-1 text-[#0c0c0e] opacity-0 transition-opacity duration-150 group-hover/msg:opacity-100 focus-within:opacity-100 max-[900px]:hidden">
          {QUICK.map((e) => <button key={e} type="button" aria-label={`React ${e}`} onClick={() => react(e)} className="grid size-8 place-items-center text-[17px] transition-transform duration-200 ease-pop hover:-translate-y-1.5 hover:scale-140">{e}</button>)}
          <button type="button" aria-label="Reply" onClick={onReply} className="grid size-8 place-items-center"><Reply size={17} strokeWidth={2.8} /></button>
          {mine && <button type="button" aria-label="Take back" onClick={() => void api.unsay(m.id).catch(announce.oops)} className="grid size-8 place-items-center"><X size={17} strokeWidth={3} /></button>}
        </span>
      )}
    </motion.li>
  )
}

/** A friend who has this chat open leans over the edge to look, and mouths along as they type. */
function Peekers({ chat, meId }: { chat: Chat; meId: string }) {
  const here = useApp((s) => s.here[chat.id])
  const typing = useApp((s) => s.typing[chat.id])
  const them = others(chat, meId).filter((p) => here?.includes(p.id) || typing?.[p.id])
  return (
    <div className="pointer-events-none absolute right-6 bottom-full left-6 z-0 flex h-16 items-end justify-end overflow-hidden" role="status" aria-label={them.filter((p) => typing?.[p.id]).map((p) => `${p.name} is typing`).join(', ')}>
      <AnimatePresence>
        {them.map((p) => (
          <motion.span key={p.id} initial={{ y: 90 }} animate={{ y: typing?.[p.id] ? 6 : 22, rotate: typing?.[p.id] ? [0, -4, 4, 0] : 0 }} exit={{ y: 90 }} transition={{ type: 'spring', stiffness: 320, damping: 20, rotate: { duration: 0.8, repeat: Infinity } }}>
            <Face face={p.face} photo={p.photo} size={72} mood={typing?.[p.id] ? 'talk' : undefined} looks />
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function Thread({ id, chat, tone }: { id: string; chat?: Chat; tone: Tone }) {
  const me = useMe()
  const wide = useWide()
  const go = useNavigate()
  const { data } = useQuery({ queryKey: keys.messages(id), queryFn: () => api.messages(id) })
  const [text, setText] = useState('')
  const [reply, setReply] = useState<Message | null>(null)
  const [adding, setAdding] = useState(false)
  const online = useApp((s) => s.online)
  const list = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const typed = useRef(0)
  const loading = useRef(false)
  const recorder = useRecorder()
  const messages = data?.messages
  const newest = messages?.at(-1)

  useEffect(() => (lookAt(id), () => lookAt(null)), [id])
  const unread = chat?.unread ?? 0
  useEffect(() => {
    if (!newest || document.hidden) return
    void api.read(id)
    if (unread) queries.setQueryData<Chat[]>(keys.chats, (all) => all?.map((c) => (c.id === id ? { ...c, unread: 0 } : c)))
  }, [id, newest?.id, unread])
  // Sit at the bottom, and stay there as things arrive and pictures load; but never pull someone down who has scrolled up to read.
  const count = messages?.length ?? 0
  const pinned = useRef(true)
  const talk = useRef<HTMLUListElement>(null)
  useLayoutEffect(() => {
    const el = list.current
    if (!el || !talk.current) return
    const settle = new ResizeObserver(() => pinned.current && el.scrollTo({ top: el.scrollHeight }))
    settle.observe(talk.current)
    settle.observe(el)
    return () => settle.disconnect()
  }, [chat === undefined])
  useLayoutEffect(() => {
    if (newest?.author.id === me.id) pinned.current = true
    if (pinned.current) list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [count, newest, me.id])
  useLayoutEffect(() => {
    const a = area.current
    if (!a) return
    a.style.height = '0'
    a.style.height = `${Math.min(a.scrollHeight, 150)}px`
  }, [text])

  const older = async () => {
    const el = list.current
    if (!data?.more || !messages?.length || !el || loading.current) return
    loading.current = true
    const from = el.scrollHeight - el.scrollTop
    const page = await api.messages(id, messages[0].id).finally(() => (loading.current = false))
    queries.setQueryData(keys.messages(id), { messages: [...page.messages.filter((m) => !messages.some((n) => n.id === m.id)), ...messages], more: page.more })
    requestAnimationFrame(() => void (el.scrollTop = el.scrollHeight - from))
  }
  const send = async (kind: MessageKind, input: { body?: string; mediaId?: string } = {}) => {
    const temp: Message = { id: `temp-${Math.random()}`, chatId: id, kind, author: me, body: input.body ?? '', media: null, post: null, replyTo: reply && { id: reply.id, author: reply.author.name, body: reply.body }, reactions: [], createdAt: new Date().toISOString(), removed: false }
    if (kind === 'text') addMessage(temp)
    setReply(null)
    sound.send()
    try {
      const real = await api.say(id, { kind, ...input, replyTo: temp.replyTo?.id ?? null })
      queries.setQueryData<{ messages: Message[]; more: boolean }>(keys.messages(id), (page) => page && { ...page, messages: [...page.messages.filter((m) => m.id !== temp.id && m.id !== real.id), real] })
      void queries.invalidateQueries({ queryKey: keys.chats })
    } catch (error) {
      queries.setQueryData<{ messages: Message[]; more: boolean }>(keys.messages(id), (page) => page && { ...page, messages: page.messages.filter((m) => m.id !== temp.id) })
      if (kind === 'text') setText(input.body ?? '')
      announce.oops(error)
    }
  }
  const say = () => {
    const body = text.trim()
    if (!body) return
    setText('')
    tellServer({ t: 'typing', chatId: id, on: false })
    typed.current = 0
    void send('text', { body })
  }
  const photos = async (files: Iterable<File>) => {
    for (const f of files) if (f.type.startsWith('image/')) await api.image(f).then((m) => send('photo', { mediaId: m.id }), announce.oops)
  }
  const take = recorder.take
  const sendVoice = () => take && void api.audio(take.blob, take.duration, take.peaks).then((m) => (recorder.clear(), send('voice', { mediaId: m.id })), announce.oops)

  if (!chat) return <div className="flex-1" />
  const them = others(chat, me.id)
  const friend = them[0]
  const lastMine = messages?.findLast((m) => m.author.id === me.id && m.kind !== 'note')
  const seen = lastMine && them.filter((p) => chat.reads[p.id] && chat.reads[p.id] >= lastMine.createdAt)
  const boop = () => friend && (sound.boop(), void api.boop(friend.id).then(() => queries.invalidateQueries({ queryKey: keys.messages(id) }), announce.oops))
  return (
    <section data-theme="light" className={cn('relative isolate flex min-w-0 flex-1 flex-col overflow-hidden bg-white', wide && 'm-3 ml-0 rounded-[2.25rem]')} style={{ color: '#0c0c0e' } as CSSProperties} aria-label={chatTitle(chat, me.id)}>
      <motion.div aria-hidden className="absolute inset-0 -z-10" initial={{ backgroundColor: tone.num }} animate={{ backgroundColor: tone.num }} />
      <header className="flex items-center gap-2 px-3 pt-4 pb-3 min-[900px]:gap-3.5 min-[900px]:px-6 min-[900px]:pt-5">
        {!wide && <GlassButton size="lg" className="w-12 !px-0" aria-label="Back" icon={<ArrowLeft strokeWidth={3.2} />} onClick={() => go({ to: '/chats' })} />}
        <button type="button" onClick={() => !chat.group && friend && go({ to: '/u/$username', params: { username: friend.username } })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left min-[900px]:gap-3.5">
          <Huddle people={them} size={wide ? 54 : 46} />
          <span className="min-w-0">
            <span className="loud block truncate text-[24px]">{chatTitle(chat, me.id)}</span>
            <span className="say block truncate pt-0.5 text-[15px] opacity-70">{chat.group ? `${chat.people.length} of you` : friend && online.has(friend.id) ? 'here now' : friend?.status || `@${friend?.username}`}</span>
          </span>
        </button>
        {!chat.group && friend && <GlassButton size={wide ? 'lg' : 'md'} onClick={boop}>Boop</GlassButton>}
        <GlassDropdownMenu>
          <GlassDropdownMenuTrigger className="size-12" aria-label="Chat options"><Ellipsis strokeWidth={3} /></GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent>
            <GlassDropdownMenuItem onSelect={() => void api.changeChat(id, { muted: !chat.muted }).then(() => queries.invalidateQueries({ queryKey: keys.chats }), announce.oops)}>{chat.muted ? 'Unmute' : 'Mute'}</GlassDropdownMenuItem>
            {chat.group && <GlassDropdownMenuItem onSelect={() => setAdding(true)}>Add people</GlassDropdownMenuItem>}
            {chat.group && <GlassDropdownMenuItem onSelect={() => { const title = prompt('Name this chat', chat.title); if (title !== null) void api.changeChat(id, { title }).then(() => queries.invalidateQueries({ queryKey: keys.chats }), announce.oops) }}>Rename</GlassDropdownMenuItem>}
            {chat.group && <GlassDropdownMenuItem onSelect={() => void api.leaveChat(id).then(() => (void queries.invalidateQueries({ queryKey: keys.chats }), go({ to: '/chats' })), announce.oops)}>Leave</GlassDropdownMenuItem>}
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </header>

      <div ref={list} className="no-bar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 min-[900px]:px-6" style={{ maskImage: 'linear-gradient(transparent, #000 22px)' }}
        onScroll={(e) => {
          const el = e.currentTarget
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
          if (el.scrollTop < 80) void older()
        }}>
        <ul ref={talk} className="flex min-h-full flex-col justify-end pt-6 pb-5">
          {messages?.map((m, i) => {
            const prev = messages[i - 1]
            const next = messages[i + 1]
            const day = localDay(new Date(m.createdAt))
            const newDay = !prev || localDay(new Date(prev.createdAt)) !== day
            const gap = !prev || Date.parse(m.createdAt) - Date.parse(prev.createdAt) > 45 * 60_000
            const mine = m.author.id === me.id
            return (
              <Fragment key={m.id}>
                {(newDay || gap) && <li className="say pt-7 pb-1 text-center text-[14px] opacity-60">{newDay ? `${dayName(day)}, ` : ''}{clock(m.createdAt)}</li>}
                {m.kind === 'note' ? <li className="say py-3 text-center text-[15px] opacity-60">{m.body}</li> : m.kind === 'boop' ? (
                  <li className="say flex items-center justify-center gap-2.5 py-3 text-[16px]"><Face face={m.author.face} photo={m.author.photo} size={34} mood="boop" />{mine ? `You booped ${friend?.name ?? 'them'}` : `${m.author.name} booped you`}</li>
                ) : (
                  <Bubble m={m} mine={mine} chat={chat} first={gap || prev?.author.id !== m.author.id || prev?.kind === 'note' || prev?.kind === 'boop'} last={!next || next.author.id !== m.author.id || next.kind === 'boop' || Date.parse(next.createdAt) - Date.parse(m.createdAt) > 45 * 60_000} onReply={() => (setReply(m), area.current?.focus())} />
                )}
              </Fragment>
            )
          })}
          {lastMine && newest?.author.id === me.id && !newest.id.startsWith('temp-') && (
            <li className="say flex items-center justify-end gap-1.5 pt-1.5 pr-2 text-[13px] opacity-60">{seen?.length ? (chat.group ? <>Seen by {seen.map((p) => <Face key={p.id} face={p.face} photo={p.photo} size={18} still />)}</> : 'Seen') : `Sent ${ago(lastMine.createdAt) === 'now' ? 'just now' : `${ago(lastMine.createdAt)} ago`}`}</li>
          )}
          {messages?.length === 0 && friend && <li className="flex flex-col items-center gap-5 pb-20 text-center"><Face face={friend.face} photo={friend.photo} size={170} looks /><p className="loud text-[32px]">Say something to {friend.name.split(' ')[0]}</p></li>}
        </ul>
      </div>

      <div className="relative z-10 px-3 pb-[max(12px,env(safe-area-inset-bottom))] min-[900px]:px-5 min-[900px]:pb-[108px]">
        <Peekers chat={chat} meId={me.id} />
        <AnimatePresence>
          {reply && (
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} className="relative mb-2 flex items-center gap-2 rounded-2xl bg-white/70 px-4 py-2 text-[15px]">
              <span className="min-w-0 flex-1 truncate"><b>{reply.author.name}</b> {reply.body || cap(reply.kind)}</span>
              <button type="button" aria-label="Don’t reply" onClick={() => setReply(null)}><X size={17} strokeWidth={3} /></button>
            </motion.div>
          )}
        </AnimatePresence>
        <form className="relative flex items-end gap-2.5 rounded-[1.75rem] bg-white p-1.5" onSubmit={(e) => (e.preventDefault(), take ? sendVoice() : say())}>
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => (void photos([...(e.target.files ?? [])]), (e.target.value = ''))} />
          {recorder.state === 'on' || take ? (
            <div className="flex h-11 min-w-0 flex-1 items-center gap-3 pl-3">
              {take ? <VoiceLine media={{ id: '', kind: 'audio', url: take.url, width: null, height: null, color: null, duration: take.duration, peaks: take.peaks }} className="w-full max-w-md" /> : <><span className="size-3.5 animate-pulse rounded-full bg-[#ff2e44]" /><span className="text-[17px] tabular-nums">{seconds(recorder.time)}</span><span className="h-2 rounded-full bg-current/25 transition-[width] duration-75" style={{ width: `${8 + recorder.level * 50}%` }} /></>}
              <button type="button" aria-label="Throw it away" onClick={() => (recorder.stop(), setTimeout(recorder.clear, 50))} className="ml-auto grid size-11 place-items-center"><X size={20} strokeWidth={3} /></button>
            </div>
          ) : (
            <>
              <button type="button" aria-label="Send a photo" onClick={() => file.current?.click()} className="grid size-11 shrink-0 place-items-center rounded-full transition-[background-color,scale] hover:bg-black/6 active:scale-90"><ImagePlus size={23} strokeWidth={2.6} /></button>
              <textarea
                ref={area}
                rows={1}
                value={text}
                autoFocus={wide}
                maxLength={4000}
                placeholder={`Message ${chat.group ? chatTitle(chat, me.id) : friend?.name.split(' ')[0] ?? ''}`}
                aria-label="Message"
                className="no-bar min-h-11 min-w-0 flex-1 resize-none bg-transparent py-[10px] text-[17px] leading-6 outline-none"
                onPaste={(e: ClipboardEvent) => e.clipboardData.files.length && (e.preventDefault(), void photos([...e.clipboardData.files]))}
                onChange={(e) => {
                  setText(e.target.value)
                  // Typing is said again every few seconds, so that it can fade by itself.
                  if (e.target.value && Date.now() - typed.current > 2500) (typed.current = Date.now()), tellServer({ t: 'typing', chatId: id, on: true })
                }}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && wide && (e.preventDefault(), say())}
              />
            </>
          )}
          {recorder.state === 'on' ? (
            <button type="button" aria-label="Stop" onClick={recorder.stop} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#ff2e44] text-white"><Square size={17} fill="currentColor" strokeWidth={0} /></button>
          ) : text.trim() || take ? (
            <motion.button key="send" initial={{ scale: 0.5 }} animate={{ scale: 1 }} whileTap={{ scale: 0.86 }} type="submit" aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0c0c0e] text-white"><ArrowUp size={22} strokeWidth={3.4} /></motion.button>
          ) : (
            <button type="button" aria-label="Record a voice note" onClick={() => void recorder.start()} className="grid size-11 shrink-0 place-items-center rounded-full transition-[background-color,scale] hover:bg-black/6 active:scale-90"><Mic size={22} strokeWidth={2.6} /></button>
          )}
        </form>
      </div>
      <PickPeople open={adding} onOpenChange={setAdding} title="Who else?" done="Add" without={chat.people.map((p) => p.id)} onPick={(ids) => void api.changeChat(id, { add: ids }).then(() => queries.invalidateQueries({ queryKey: keys.chats }), announce.oops)} />
    </section>
  )
}
