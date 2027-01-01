import { Hono } from 'hono'
import { z } from 'zod'
import { allow, send } from '../bus'
import { type Env, checkPassword, DECOY, fail, hashPassword, ipOf, requireUser, signIn, signOut } from '../auth'
import { newId, sql } from '../db'
import { INVITE_CODE } from '../env'
import * as is from '../input'
import { dropFiles } from '../media'
import { pushKey } from '../notify'
import { friendIds, meView } from '../views'
import { hangUp } from '../live'

const RESERVED = new Set(['admin', 'api', 'about', 'help', 'login', 'join', 'map', 'chats', 'settings', 'media', 'support', 'root', '2027'])

export const auth = new Hono<Env>()
  .get('/options', (c) => c.json({ invite: !!INVITE_CODE }))
  .get('/taken/:username', async (c) => {
    if (!(await allow(`taken:${ipOf(c)}`, 60, 60))) fail(429, 'Slow down a little.')
    const username = c.req.param('username').toLowerCase()
    const [row] = await sql`select 1 from users where username = ${username}`
    return c.json({ taken: !!row || RESERVED.has(username) })
  })
  .post('/join', async (c) => {
    const ip = ipOf(c)
    if (!(await allow(`join:${ip}`, 10, 3600))) fail(429, 'Too many new accounts from here. Try again in an hour.')
    const input = await is.read(c, z.object({ name: is.name, username: is.username, password: is.password, face: is.face, invite: z.string().optional() }))
    if (INVITE_CODE && input.invite?.trim() !== INVITE_CODE) fail(403, 'That invite code does not open this door.')
    if (RESERVED.has(input.username)) fail(409, 'That username is taken.')
    const id = newId()
    const [row] = await sql`
      insert into users (id, username, name, face, password) values (${id}, ${input.username}, ${input.name}, ${sql.json(input.face)}, ${await hashPassword(input.password)})
      on conflict (username) do nothing returning id`
    if (!row) fail(409, 'That username is taken.')
    await signIn(c, id)
    return c.json(await meView(id), 201)
  })
  .post('/login', async (c) => {
    const input = await is.read(c, z.object({ username: z.string().trim().toLowerCase().max(40), password: z.string().max(200) }))
    if (!(await allow(`login:${ipOf(c)}`, 30, 600)) || !(await allow(`login:${input.username}`, 10, 600))) fail(429, 'Too many tries. Wait ten minutes.')
    const [user] = await sql<{ id: string; password: string }[]>`select id, password from users where username = ${input.username.replace(/^@/, '')}`
    const right = await checkPassword(input.password, user?.password ?? DECOY)
    if (!user || !right) return fail(403, 'That username and password do not match.')
    await signIn(c, user.id)
    return c.json(await meView(user.id))
  })
  .post('/logout', async (c) => {
    await signOut(c)
    return c.body(null, 204)
  })

const settings = z.object({ theme: z.enum(['auto', 'light', 'dark']), sounds: z.boolean(), motion: z.enum(['full', 'calm']), ghost: z.enum(['live', 'fuzzy', 'ghost']) }).partial()

/** The server calls these addresses by itself, so they have to be the ones browsers give out, and nothing else. */
const PUSH_SERVICES = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/
const isPushService = (u: string) => {
  const url = URL.parse(u)
  return url?.protocol === 'https:' && !url.port && PUSH_SERVICES.test(url.hostname)
}

export const me = new Hono<Env>()
  .use(requireUser)
  .get('/', async (c) => c.json(await meView(c.get('me'))))
  .patch('/', async (c) => {
    const id = c.get('me')
    const input = await is.read(c, z.object({ name: is.name, bio: is.words(160), status: is.words(40), face: is.face, photoId: z.string().nullable(), settings }).partial())
    if (input.photoId) {
      const [mine] = await sql`select 1 from media where id = ${input.photoId} and owner_id = ${id} and kind = 'image'`
      if (!mine) fail(404, 'That picture is gone.')
    }
    await sql`
      update users set
        name = coalesce(${input.name ?? null}, name), bio = coalesce(${input.bio ?? null}, bio), status = coalesce(${input.status ?? null}, status),
        face = coalesce(${input.face ? sql.json(input.face) : null}::jsonb, face),
        photo_id = ${input.photoId === undefined ? sql`photo_id` : input.photoId},
        settings = settings || ${sql.json(input.settings ?? {})}::jsonb
      where id = ${id}`
    // Going dark takes the spot off the map at once, and out of the database.
    if (input.settings?.ghost === 'ghost') {
      await sql`delete from spots where user_id = ${id}`
      send(await friendIds(id), { t: 'spot-gone', id })
    }
    return c.json(await meView(id))
  })
  .post('/password', async (c) => {
    const id = c.get('me')
    const input = await is.read(c, z.object({ current: z.string().max(200), next: is.password }))
    if (!(await allow(`password:${id}`, 10, 600))) fail(429, 'Too many tries. Wait ten minutes.')
    const [user] = await sql<{ password: string }[]>`select password from users where id = ${id}`
    if (!(await checkPassword(input.current, user.password))) fail(403, 'That is not your current password.')
    await sql`update users set password = ${await hashPassword(input.next)} where id = ${id}`
    await sql`delete from sessions where user_id = ${id} and id <> ${c.get('session').sessionId}`
    hangUp(id, c.get('session').sessionId)
    return c.body(null, 204)
  })
  .get('/sessions', async (c) => {
    const rows = await sql<{ id: string; agent: string; created_at: Date; seen_at: Date }[]>`select id, agent, created_at, seen_at from sessions where user_id = ${c.get('me')} and expires_at > now() order by seen_at desc`
    return c.json(rows.map((s) => ({ id: s.id.slice(0, 16), agent: s.agent, createdAt: s.created_at, seenAt: s.seen_at, here: s.id === c.get('session').sessionId })))
  })
  .delete('/sessions/:id', async (c) => {
    const rows = await sql<{ id: string }[]>`delete from sessions where user_id = ${c.get('me')} and left(id, 16) = ${c.req.param('id')} returning id`
    for (const row of rows) hangUp(c.get('me'), undefined, row.id)
    return c.body(null, 204)
  })
  .delete('/', async (c) => {
    const id = c.get('me')
    const input = await is.read(c, z.object({ password: z.string().max(200) }))
    const [user] = await sql<{ password: string }[]>`select password from users where id = ${id}`
    if (!(await checkPassword(input.password, user.password))) fail(403, 'That is not your password.')
    const friends = await friendIds(id)
    const files = await sql<{ id: string; ext: string }[]>`select id, ext from media where owner_id = ${id}`
    await sql`delete from users where id = ${id}`
    await sql`delete from chats c where not exists (select 1 from chat_people where chat_id = c.id)`
    await dropFiles([...files])
    await signOut(c)
    hangUp(id)
    send(friends, { t: 'friends' })
    return c.body(null, 204)
  })
  .get('/push-key', async (c) => c.json({ key: await pushKey() }))
  .post('/push', async (c) => {
    const input = await is.read(c, z.object({ endpoint: z.url().max(1000).refine(isPushService), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }))
    await sql`insert into push_targets (endpoint, user_id, keys) values (${input.endpoint}, ${c.get('me')}, ${sql.json(input.keys)})
      on conflict (endpoint) do update set user_id = excluded.user_id, keys = excluded.keys`
    return c.body(null, 204)
  })
  .post('/push/off', async (c) => {
    const input = await is.read(c, z.object({ endpoint: z.string().max(1000) }))
    await sql`delete from push_targets where endpoint = ${input.endpoint} and user_id = ${c.get('me')}`
    return c.body(null, 204)
  })
