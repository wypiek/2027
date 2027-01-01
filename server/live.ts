import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { type WebSocket, WebSocketServer } from 'ws'
import type { ClientEvent, ServerEvent } from '../shared/types'
import { arrive, isOnline, leave, listen, redis, send } from './bus'
import { sessionFor, tokenFrom } from './auth'
import { newId, sql } from './db'
import { friendIds } from './views'

type Line = { socket: WebSocket; id: string; userId: string; sessionId: string; here: string | null; alive: boolean }
const lines = new Map<string, Set<Line>>()

const post = (line: Line, event: ServerEvent) => line.socket.readyState === line.socket.OPEN && line.socket.send(JSON.stringify(event))

/** Closes someone's sockets: all of them, all but one session's, or one session's alone. */
export function hangUp(userId: string, exceptSession?: string, onlySession?: string) {
  for (const line of lines.get(userId) ?? []) if (onlySession ? line.sessionId === onlySession : line.sessionId !== exceptSession) line.socket.close(4001)
}

const inChat = async (chatId: string, userId: string) => (await sql<{ user_id: string }[]>`select user_id from chat_people where chat_id = ${chatId} and exists (select 1 from chat_people where chat_id = ${chatId} and user_id = ${userId})`).map((r) => r.user_id)

// Who has a chat open right now: one short-lived key each, so a closed laptop drops out by itself.
async function look(line: Line, chatId: string | null) {
  const before = line.here
  if (before === chatId && !chatId) return
  line.here = chatId
  for (const chat of new Set([before, chatId])) {
    if (!chat) continue
    const ids = await inChat(chat, line.userId)
    if (!ids.length) continue
    if (chat === chatId) await redis.set(`here:${chat}:${line.userId}`, '1', 'EX', 45)
    else await redis.del(`here:${chat}:${line.userId}`)
    const flags = await redis.mget(ids.map((id) => `here:${chat}:${id}`))
    send(ids, { t: 'here', chatId: chat, ids: ids.filter((_, i) => flags[i]) })
  }
}

async function onMessage(line: Line, raw: string) {
  let event: ClientEvent
  try {
    event = JSON.parse(raw)
  } catch {
    return
  }
  line.alive = true
  if (event.t === 'typing' && typeof event.chatId === 'string') {
    const ids = await inChat(event.chatId, line.userId)
    send(ids.filter((id) => id !== line.userId), { t: 'typing', chatId: event.chatId, userId: line.userId, on: !!event.on })
  } else if (event.t === 'here') await look(line, typeof event.chatId === 'string' ? event.chatId : null)
}

async function onOpen(socket: WebSocket, userId: string, sessionId: string) {
  const line: Line = { socket, id: newId(), userId, sessionId, here: null, alive: true }
  lines.set(userId, (lines.get(userId) ?? new Set()).add(line))
  socket.on('pong', () => (line.alive = true))
  socket.on('message', (data) => void onMessage(line, String(data)).catch(() => {}))
  socket.on('error', () => socket.terminate())
  socket.on('close', async () => {
    const mine = lines.get(userId)
    mine?.delete(line)
    if (!mine?.size) lines.delete(userId)
    await look(line, null).catch(() => {})
    if (await leave(userId, line.id).catch(() => false)) send(await friendIds(userId), { t: 'presence', id: userId, online: false })
  })
  const friends = await friendIds(userId)
  const wasOn = (await isOnline([userId])).has(userId)
  await arrive(userId, line.id)
  if (!wasOn) send(friends, { t: 'presence', id: userId, online: true })
  post(line, { t: 'hello', online: [...(await isOnline(friends))] })
}

export async function live(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 })
  server.on('upgrade', async (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
    socket.on('error', () => socket.destroy())
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return refuse('404 Not Found')
    // Another site's page must not open this socket with our cookie.
    const origin = req.headers.origin && new URL(req.headers.origin).host
    if (origin !== (req.headers['x-forwarded-host'] ?? req.headers.host)) return refuse('403 Forbidden')
    const session = await sessionFor(tokenFrom(req.headers.cookie)).catch(() => null)
    if (!session) return refuse('401 Unauthorized')
    wss.handleUpgrade(req, socket, head, (ws) => void onOpen(ws, session.userId, session.sessionId).catch(() => ws.terminate()))
  })
  await listen((to, event) => {
    const text = JSON.stringify(event)
    const targets = to === 'all' ? [...lines.values()] : to.flatMap((id) => lines.get(id) ?? [])
    for (const set of targets) for (const line of set) if (line.socket.readyState === line.socket.OPEN) line.socket.send(text)
  })
  setInterval(() => {
    for (const set of lines.values())
      for (const line of set) {
        if (!line.alive) {
          line.socket.terminate()
          continue
        }
        line.alive = false
        line.socket.ping()
        void arrive(line.userId, line.id).catch(() => {})
        if (line.here) void redis.expire(`here:${line.here}:${line.userId}`, 45).catch(() => {})
      }
  }, 20_000).unref()
}
