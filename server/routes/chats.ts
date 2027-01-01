import { Hono } from 'hono'
import { z } from 'zod'
import { allow, send } from '../bus'
import { type Env, fail, requireUser } from '../auth'
import { newId, sql } from '../db'
import * as is from '../input'
import { dropMedia } from '../media'
import { push } from '../notify'
import { chatsView, type MessageRow, messagesView, personFor, postFor } from '../views'

const members = async (chatId: string) => (await sql<{ user_id: string }[]>`select user_id from chat_people where chat_id = ${chatId}`).map((r) => r.user_id)
async function inside(me: string, chatId: string) {
  const ids = await members(chatId)
  return ids.includes(me) ? ids : fail(404, 'That chat is not here.')
}

/** Writes a message and hands it to everyone in the chat. */
async function say(chatId: string, me: string, m: { kind: MessageRow['kind']; body?: string; mediaId?: string | null; postId?: string | null; replyTo?: string | null }) {
  const [row] = await sql<MessageRow[]>`
    insert into messages (id, chat_id, author_id, kind, body, media_id, post_id, reply_to)
    values (${newId()}, ${chatId}, ${me}, ${m.kind}, ${m.body ?? ''}, ${m.mediaId ?? null}, ${m.postId ?? null}, ${m.replyTo ?? null}) returning *`
  await sql`update chats set last_at = ${row.created_at} where id = ${chatId}`
  await sql`update chat_people set read_at = ${row.created_at} where chat_id = ${chatId} and user_id = ${me}`
  const ids = await members(chatId)
  // A shared post is looked up for each reader: some of them may not be allowed to see it.
  const views = await Promise.all((row.post_id ? ids : [me]).map((id) => messagesView(id, [row])))
  if (row.post_id) ids.forEach((id, i) => send([id], { t: 'message', message: views[i][0] }))
  else send(ids, { t: 'message', message: views[0][0] })
  const away = await sql<{ user_id: string; is_group: boolean; title: string }[]>`
    select cp.user_id, c.is_group, c.title from chat_people cp join chats c on c.id = cp.chat_id where cp.chat_id = ${chatId} and not cp.muted and cp.user_id <> ${me}`
  const who = (await personFor(me)).name
  const SAYS: Record<string, string> = { photo: 'sent a photo', voice: 'sent a voice note', post: 'shared a post', boop: 'booped you' }
  for (const to of away) void push(to.user_id, { title: to.is_group && to.title ? `${who} in ${to.title}` : who, body: m.body || SAYS[m.kind] || '', url: `/chats/${chatId}`, tag: chatId }).catch(() => {})
  return views[row.post_id ? ids.indexOf(me) : 0][0]
}

const change = async (me: string, messageId: string) => {
  const [row] = await sql<MessageRow[]>`select * from messages where id = ${messageId}`
  if (!row) return fail(404, 'That message is gone.')
  const ids = await inside(me, row.chat_id)
  return { row, tellAll: async () => {
    const [fresh] = await sql<MessageRow[]>`select * from messages where id = ${messageId}`
    await Promise.all(ids.map(async (id) => send([id], { t: 'message-change', message: (await messagesView(id, [fresh]))[0] })))
  } }
}

const PAGE = 40
export const chats = new Hono<Env>()
  .use(requireUser)
  .get('/chats', async (c) => c.json(await chatsView(c.get('me'))))
  .post('/chats', async (c) => {
    const me = c.get('me')
    const input = await is.read(c, z.object({ people: z.array(z.string()).min(1, 'Pick someone to talk to.').max(24, 'Twenty-five is a full room.'), title: is.words(40).default('') }))
    const others = [...new Set(input.people)].filter((id) => id !== me)
    const friends = await sql<{ id: string }[]>`select id from users where id = any(${others}) and are_friends(${me}, id)`
    if (!others.length || friends.length !== others.length) fail(403, 'You can only chat with friends.')
    if (others.length === 1 && !input.title) {
      const pair = [me, others[0]].sort().join(':')
      const [chat] = await sql<{ id: string }[]>`insert into chats (id, is_group, pair) values (${newId()}, false, ${pair}) on conflict (pair) do update set pair = excluded.pair returning id`
      await sql`insert into chat_people ${sql([me, others[0]].map((user_id) => ({ chat_id: chat.id, user_id })))} on conflict do nothing`
      return c.json((await chatsView(me, chat.id))[0])
    }
    if (!(await allow(`group:${me}`, 20, 3600))) fail(429, 'That is a lot of groups. Try again later.')
    const id = newId()
    await sql`insert into chats (id, is_group, title) values (${id}, true, ${input.title})`
    await sql`insert into chat_people ${sql([me, ...others].map((user_id) => ({ chat_id: id, user_id })))}`
    await say(id, me, { kind: 'note', body: 'started this group' })
    send([me, ...others], { t: 'chats' })
    return c.json((await chatsView(me, id))[0], 201)
  })
  .get('/chats/:id', async (c) => c.json((await chatsView(c.get('me'), c.req.param('id')))[0] ?? fail(404, 'That chat is not here.')))
  .patch('/chats/:id', async (c) => {
    const me = c.get('me')
    const id = c.req.param('id')
    const ids = await inside(me, id)
    const input = await is.read(c, z.object({ title: is.words(40), muted: z.boolean(), add: z.array(z.string()).max(24) }).partial())
    if (input.muted !== undefined) await sql`update chat_people set muted = ${input.muted} where chat_id = ${id} and user_id = ${me}`
    const [chat] = await sql<{ is_group: boolean }[]>`select is_group from chats where id = ${id}`
    if (chat.is_group && input.title !== undefined) {
      await sql`update chats set title = ${input.title} where id = ${id}`
      await say(id, me, { kind: 'note', body: input.title ? `named this “${input.title}”` : 'took the name off' })
    }
    if (chat.is_group && input.add?.length) {
      const fresh = await sql<{ id: string; name: string }[]>`select id, name from users where id = any(${input.add}) and are_friends(${me}, id) and id <> all(${ids})`
      if (ids.length + fresh.length > 25) fail(409, 'Twenty-five is a full room.')
      if (fresh.length) {
        await sql`insert into chat_people ${sql(fresh.map((u) => ({ chat_id: id, user_id: u.id })))}`
        await say(id, me, { kind: 'note', body: `brought in ${fresh.map((u) => u.name).join(', ')}` })
      }
    }
    send(await members(id), { t: 'chats' })
    return c.json((await chatsView(me, id))[0])
  })
  .post('/chats/:id/leave', async (c) => {
    const me = c.get('me')
    const id = c.req.param('id')
    await inside(me, id)
    const [chat] = await sql<{ is_group: boolean }[]>`select is_group from chats where id = ${id}`
    if (!chat.is_group) fail(400, 'You can only leave groups.')
    await say(id, me, { kind: 'note', body: 'left' })
    await sql`delete from chat_people where chat_id = ${id} and user_id = ${me}`
    await sql`delete from chats c where id = ${id} and not exists (select 1 from chat_people where chat_id = c.id)`
    send([me, ...(await members(id))], { t: 'chats' })
    return c.body(null, 204)
  })
  .get('/chats/:id/messages', async (c) => {
    const me = c.get('me')
    await inside(me, c.req.param('id'))
    const before = c.req.query('before')
    const rows = await sql<MessageRow[]>`select * from messages where chat_id = ${c.req.param('id')} ${before ? sql`and id < ${before}` : sql``} order by id desc limit ${PAGE}`
    return c.json({ messages: (await messagesView(me, [...rows])).reverse(), more: rows.length === PAGE })
  })
  .post('/chats/:id/messages', async (c) => {
    const me = c.get('me')
    const id = c.req.param('id')
    const ids = await inside(me, id)
    if (!(await allow(`say:${me}`, 90, 60))) fail(429, 'Slow down a little.')
    const input = await is.read(c, z.object({ kind: z.enum(['text', 'photo', 'voice', 'post', 'boop']), body: is.words(2000).default(''), mediaId: z.string().nullable().default(null), postId: z.string().nullable().default(null), replyTo: z.string().nullable().default(null) }))
    const [chat] = await sql<{ is_group: boolean }[]>`select is_group from chats where id = ${id}`
    if (!chat.is_group) {
      const other = ids.find((x) => x !== me)
      const [apart] = other ? await sql<{ yes: boolean }[]>`select are_apart(${me}, ${other}) as yes` : [{ yes: true }]
      if (apart.yes) fail(403, 'You cannot message this person.')
    }
    if (input.kind === 'text' && !input.body) fail(400, 'Say something first.')
    if (input.kind === 'photo' || input.kind === 'voice') {
      const [media] = await sql`select 1 from media where id = ${input.mediaId ?? ''} and owner_id = ${me} and kind = ${input.kind === 'photo' ? 'image' : 'audio'}`
      if (!media) fail(400, 'That upload did not make it. Try again.')
    }
    if (input.kind === 'post' && !(input.postId && (await postFor(me, input.postId)))) fail(404, 'That post is gone.')
    if (input.replyTo) {
      const [quoted] = await sql`select 1 from messages where id = ${input.replyTo} and chat_id = ${id}`
      if (!quoted) input.replyTo = null
    }
    return c.json(await say(id, me, { ...input, mediaId: input.kind === 'photo' || input.kind === 'voice' ? input.mediaId : null, postId: input.kind === 'post' ? input.postId : null }), 201)
  })
  .post('/chats/:id/read', async (c) => {
    const me = c.get('me')
    const id = c.req.param('id')
    const ids = await inside(me, id)
    const [row] = await sql<{ read_at: Date }[]>`update chat_people set read_at = now() where chat_id = ${id} and user_id = ${me} returning read_at`
    send(ids, { t: 'read', chatId: id, userId: me, at: row.read_at.toISOString() })
    return c.body(null, 204)
  })
  .post('/messages/:id/react', async (c) => {
    const me = c.get('me')
    const { row, tellAll } = await change(me, c.req.param('id'))
    const input = await is.read(c, z.object({ emoji: z.string().min(1).max(16).regex(/^\p{RGI_Emoji}$/v, 'One emoji at a time.') }))
    const gone = await sql`delete from message_reactions where message_id = ${row.id} and user_id = ${me} and emoji = ${input.emoji} returning 1`
    if (!gone.length) await sql`insert into message_reactions (message_id, user_id, emoji) values (${row.id}, ${me}, ${input.emoji})`
    await tellAll()
    return c.body(null, 204)
  })
  .delete('/messages/:id', async (c) => {
    const me = c.get('me')
    const { row, tellAll } = await change(me, c.req.param('id'))
    if (row.author_id !== me) fail(403, 'That message is not yours.')
    await sql`update messages set removed = true, body = '', media_id = null, post_id = null where id = ${row.id}`
    if (row.media_id) await dropMedia([row.media_id])
    await tellAll()
    return c.body(null, 204)
  })
