
import type { Chat, ClientEvent, Message, Post, ServerEvent, Spot } from '@shared/types'
import { api, keys, queries } from '@/lib/api'
import { buzz, sound } from '@/lib/sound'
import { useApp } from './store'
import { announce } from './announce'

let socket: WebSocket | undefined
let wanted = false
let tries = 0
let meId = ''
let looking: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined

export const tellServer = (event: ClientEvent) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(event))
/** Which chat is open in front of this person, so their friends can see them peek over it. */
export const lookAt = (chatId: string | null) => {
  looking = chatId
  tellServer({ t: 'here', chatId })
}

type DayPage = { posts: Post[]; more: boolean }
/** Changes one post wherever it is cached. */
export function patchPost(id: string, change: (post: Post) => Post) {
  queries.setQueriesData<DayPage>({ queryKey: ['day'] }, (page) => page && (page.posts.some((p) => p.id === id) ? { ...page, posts: page.posts.map((p) => (p.id === id ? change(p) : p)) } : page))
  queries.setQueryData<Post>(keys.post(id), (post) => post && change(post))
}
const stale = (...queryKey: unknown[]) => void queries.invalidateQueries({ queryKey })

export function addMessage(message: Message) {
  queries.setQueryData<{ messages: Message[]; more: boolean }>(keys.messages(message.chatId), (page) =>
    page && !page.messages.some((m) => m.id === message.id) ? { ...page, messages: [...page.messages, message] } : page)
}

function hear(event: ServerEvent) {
  const app = useApp.getState()
  switch (event.t) {
    case 'hello':
      return app.set({ online: new Set(event.online) })
    case 'presence': {
      const online = new Set(app.online)
      if (event.online) online.add(event.id)
      else online.delete(event.id)
      return app.set({ online })
    }
    case 'post':
      if (event.authorId !== meId) sound.pop()
      stale('calendar'), stale('day', event.day), stale('post', event.id), stale('profile')
      return
    case 'post-gone':
      queries.setQueriesData<DayPage>({ queryKey: ['day', event.day] }, (page) => page && { ...page, posts: page.posts.filter((p) => p.id !== event.id) })
      queries.removeQueries({ queryKey: keys.post(event.id) })
      return stale('calendar')
    case 'sticker':
      if (event.sticker.by.id !== meId) sound.smack()
      return patchPost(event.postId, (p) => (p.stickers.some((s) => s.id === event.sticker.id || (event.sticker.by.id === meId && s.id.startsWith('temp-'))) ? p : { ...p, stickers: [...p.stickers, event.sticker] }))
    case 'sticker-gone':
      return patchPost(event.postId, (p) => ({ ...p, stickers: p.stickers.filter((s) => s.id !== event.id) }))
    case 'comment': {
      const had = queries.getQueryData<{ id: string }[]>(keys.comments(event.postId))
      if (had?.some((c) => c.id === event.comment.id)) return
      queries.setQueryData(keys.comments(event.postId), had && [...had, event.comment])
      return patchPost(event.postId, (p) => ({ ...p, comments: p.comments + 1 }))
    }
    case 'comment-gone':
      queries.setQueryData<{ id: string }[]>(keys.comments(event.postId), (list) => list?.filter((c) => c.id !== event.id))
      return patchPost(event.postId, (p) => ({ ...p, comments: Math.max(0, p.comments - 1) }))
    case 'poll':
      return patchPost(event.postId, (p) => (p.poll ? { ...p, poll: { ...p.poll, options: event.options, total: event.options.reduce((n, o) => n + o.votes, 0) } } : p))
    case 'message': {
      const { message } = event
      addMessage(message)
      const typing = { ...app.typing[message.chatId] }
      delete typing[message.author.id]
      app.set({ typing: { ...app.typing, [message.chatId]: typing } })
      if (message.author.id !== meId) {
        const chat = queries.getQueryData<Chat[]>(keys.chats)?.find((c) => c.id === message.chatId)
        if (looking !== message.chatId && !chat?.muted && message.kind !== 'note') announce.message(message)
        else sound.get()
      }
      stale('chats'), stale('me')
      return
    }
    case 'message-change':
      queries.setQueryData<{ messages: Message[]; more: boolean }>(keys.messages(event.message.chatId), (page) => page && { ...page, messages: page.messages.map((m) => (m.id === event.message.id ? event.message : m)) })
      return stale('chats')
    case 'read':
      queries.setQueryData<Chat[]>(keys.chats, (chats) => chats?.map((c) => (c.id !== event.chatId ? c : event.userId === meId ? { ...c, unread: 0 } : { ...c, reads: { ...c.reads, [event.userId]: event.at } })))
      if (event.userId === meId) stale('me')
      return
    case 'typing': {
      const typing = { ...app.typing[event.chatId] }
      if (event.on) typing[event.userId] = Date.now()
      else delete typing[event.userId]
      return app.set({ typing: { ...app.typing, [event.chatId]: typing } })
    }
    case 'here':
      return app.set({ here: { ...app.here, [event.chatId]: event.ids.filter((id) => id !== meId) } })
    case 'chats':
      return stale('chats')
    case 'spot':
      return void queries.setQueryData<{ spots: Spot[]; posts: unknown[] }>(keys.map, (map) => map && { ...map, spots: [...map.spots.filter((s) => s.person.id !== event.spot.person.id), event.spot] })
    case 'spot-gone':
      return void queries.setQueryData<{ spots: Spot[]; posts: unknown[] }>(keys.map, (map) => map && { ...map, spots: map.spots.filter((s) => s.person.id !== event.id) })
    case 'boop':
      sound.boop()
      buzz([30, 40, 60])
      return app.set({ boops: [...app.boops, { key: Date.now() + Math.random(), from: event.from }] })
    case 'activity':
      stale('activity'), stale('me')
      // A boop already flew across the screen.
      if (event.activity.kind !== 'boop') announce.activity(event.activity)
      return
    case 'friends':
      stale('friends'), stale('asks'), stale('people'), stale('profile'), stale('map'), stale('calendar'), stale('day'), stale('chats')
  }
}

function open() {
  clearTimeout(timer)
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
  socket = ws
  ws.onopen = () => {
    // After a gap, whatever is on screen may have moved on.
    if (tries > 0) void queries.invalidateQueries()
    tries = 0
    if (looking) tellServer({ t: 'here', chatId: looking })
  }
  ws.onmessage = (e) => hear(JSON.parse(e.data))
  ws.onclose = (e) => {
    if (socket !== ws) return
    socket = undefined
    if (e.code === 4001) return void api.me().catch(() => location.reload())
    if (wanted) timer = setTimeout(open, Math.min(15_000, 600 * 2 ** tries++) * (0.7 + Math.random() * 0.6))
  }
}
export function connect(id: string) {
  meId = id
  if (wanted) return
  wanted = true
  open()
}
export function disconnect() {
  wanted = false
  clearTimeout(timer)
  socket?.close()
  socket = undefined
}
window.addEventListener('online', () => wanted && !socket && open())
/** Typing that was never taken back (a closed tab) fades by itself. */
setInterval(() => {
  const { typing, set } = useApp.getState()
  const cutoff = Date.now() - 6000
  let changed = false
  const next = Object.fromEntries(Object.entries(typing).map(([chat, who]) => {
    const kept = Object.fromEntries(Object.entries(who).filter(([, at]) => at > cutoff))
    if (Object.keys(kept).length !== Object.keys(who).length) changed = true
    return [chat, kept]
  }))
  if (changed) set({ typing: next })
}, 2000)
