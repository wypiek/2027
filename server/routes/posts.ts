import { Hono } from 'hono'
import { z } from 'zod'
import { diffDays, isDay, localDay, TONES } from '../../shared/days'
import { STICKERS } from '../../shared/stickers'
import type { Calendar, Sticker } from '../../shared/types'
import { allow, send } from '../bus'
import { type Env, fail, requireUser, viewer } from '../auth'
import { newId, sql } from '../db'
import * as is from '../input'
import { dropMedia } from '../media'
import { tell } from '../notify'
import { audienceOf, commentsView, personFor, POST_COLUMNS, type PostRow, pollTally, postFor, postsView } from '../views'

/** `friends`: you and yours. `everyone`: whatever people made public. */
const within = (scope: string | undefined, me: string) =>
  scope === 'everyone'
    ? sql`p.audience = 'everyone' and not are_apart(${me}, p.author_id)`
    : sql`(p.author_id = ${me} or are_friends(${me}, p.author_id))`

const PAGE = 24

async function mine(c: { get: (k: 'me' | 'session') => unknown }, id: string) {
  const [post] = await sql<{ author_id: string; media_ids: string[]; day: string }[]>`select author_id, media_ids, day from posts where id = ${id}`
  if (!post) return fail(404, 'That post is gone.')
  const role = (c.get('session') as { role: string }).role
  if (post.author_id !== c.get('me') && role !== 'admin') return fail(403, 'That post is not yours.')
  return post
}
export async function removePost(id: string, post: { author_id: string; media_ids: string[]; day: string }) {
  await sql`delete from posts where id = ${id}`
  await dropMedia(post.media_ids)
  send('all', { t: 'post-gone', id, day: post.day })
}
/** The post, unless it is out of this person's sight or still sealed. */
const openPost = async (me: string, id: string) => {
  const post = (await postFor(me, id)) ?? fail(404, 'That post is gone.')
  return post.sealed ? fail(403, 'Still sealed. Come back when it opens.') : post
}

export const posts = new Hono<Env>()
  // A public post opens for anyone who has its link.
  .get('/posts/:id', async (c) => c.json((await postFor(await viewer(c), c.req.param('id'))) ?? fail(404, 'That post is gone, or it is not for you.')))
  .use(requireUser)
  .get('/calendar', async (c) => {
    const rows = await sql<{ day: string; posts: number; sealed: number }[]>`
      select day, count(*) filter (where opened)::int as posts, count(*) filter (where not opened)::int as sealed from posts p where ${within(c.req.query('scope'), c.get('me'))} group by day`
    return c.json(Object.fromEntries(rows.map((r) => [r.day, { posts: r.posts, sealed: r.sealed }])) satisfies Calendar)
  })
  .get('/days/:day', async (c) => {
    const day = c.req.param('day')
    if (!isDay(day)) fail(400, 'That is not a day.')
    const before = c.req.query('before')
    const rows = await sql<PostRow[]>`
      select ${POST_COLUMNS} from posts p where p.day = ${day} and ${within(c.req.query('scope'), c.get('me'))} ${before ? sql`and p.id < ${before}` : sql``}
      order by p.id desc limit ${PAGE}`
    return c.json({ posts: await postsView(c.get('me'), rows), more: rows.length === PAGE })
  })
  .post('/posts', async (c) => {
    const me = c.get('me')
    if (!(await allow(`post:${me}`, 60, 3600))) fail(429, 'That is plenty for one hour. Go outside, come back.')
    const input = await is.read(
      c,
      z.object({
        kind: z.enum(['photo', 'words', 'voice', 'poll']),
        day: is.day,
        body: is.words(600).default(''),
        tone: is.tone.default(TONES[0].name),
        mediaIds: z.array(z.string()).max(6).default([]),
        audience: z.enum(['friends', 'everyone']),
        place: z.object({ name: is.words(40), lat: is.lat.nullable().default(null), lng: is.lng.nullable().default(null) }).nullable().default(null),
        options: z.array(is.words(60).pipe(z.string().min(1, 'Every answer needs a word or two.'))).min(2, 'A poll needs two answers.').max(4).optional(),
        opensAt: z.iso.datetime().nullable().default(null),
      }),
    )
    const opensAt = input.opensAt ? new Date(input.opensAt) : null
    if (opensAt) {
      if (opensAt.getTime() < Date.now() + 60_000) fail(400, 'A capsule has to open in the future.')
      if (opensAt.getTime() > Date.now() + 5 * 366 * 86400_000) fail(400, 'Five years is as far as a capsule goes.')
      if (Math.abs(diffDays(input.day, localDay(opensAt))) > 1) fail(400, 'That capsule is on the wrong day.')
    } else if (Math.abs(diffDays(input.day, localDay())) > 1) fail(400, 'Posts go on today. Seal a capsule for later.')
    if ((input.kind === 'photo' || input.kind === 'voice') !== input.mediaIds.length > 0) fail(400, input.kind === 'photo' ? 'Pick a photo first.' : 'Record something first.')
    if ((input.kind === 'words' || input.kind === 'poll') && !input.body) fail(400, input.kind === 'poll' ? 'Ask something first.' : 'Say something first.')
    if (input.kind === 'poll' && !input.options) fail(400, 'A poll needs two answers.')
    if (input.mediaIds.length) {
      const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from media where id = any(${input.mediaIds}) and owner_id = ${me} and kind = ${input.kind === 'voice' ? 'audio' : 'image'}`
      if (n !== new Set(input.mediaIds).size) fail(400, 'One of those uploads did not make it. Try adding it again.')
    }
    const id = newId()
    await sql`
      insert into posts (id, author_id, kind, day, body, tone, media_ids, audience, place, lat, lng, options, opens_at, opened)
      values (${id}, ${me}, ${input.kind}, ${input.day}, ${input.body}, ${input.tone}, ${input.mediaIds}, ${input.audience},
        ${input.place?.name || null}, ${input.place?.lat ?? null}, ${input.place?.lng ?? null}, ${input.kind === 'poll' ? sql.json(input.options!) : null}, ${opensAt}, ${!opensAt})`
    send(input.audience === 'everyone' ? 'all' : await audienceOf(me), { t: 'post', id, day: input.day, authorId: me })
    return c.json(await postFor(me, id), 201)
  })
  .delete('/posts/:id', async (c) => {
    await removePost(c.req.param('id'), await mine(c, c.req.param('id')))
    return c.body(null, 204)
  })
  .post('/posts/:id/stickers', async (c) => {
    const me = c.get('me')
    if (!(await allow(`sticker:${me}`, 60, 60))) fail(429, 'You are out of stickers for a minute.')
    const post = await openPost(me, c.req.param('id'))
    const input = await is.read(c, z.object({ sticker: z.enum(STICKERS), x: z.number().min(0).max(1), y: z.number().min(0).max(1), turn: z.number().min(-45).max(45), size: z.number().min(0.6).max(1.6) }))
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from stickers where post_id = ${post.id} and user_id = ${me}`
    if (n >= 8) fail(409, 'Eight stickers each. Peel one off first.')
    const sticker: Sticker = { id: newId(), ...input, by: await personFor(me) }
    await sql`insert into stickers (id, post_id, user_id, sticker, x, y, turn, size) values (${sticker.id}, ${post.id}, ${me}, ${input.sticker}, ${input.x}, ${input.y}, ${input.turn}, ${input.size})`
    send([...new Set([me, ...(await audienceOf(post.author.id))])], { t: 'sticker', postId: post.id, day: post.day, sticker })
    if (n === 0) await tell(post.author.id, 'sticker', { actor: me, post: post.id, detail: input.sticker })
    return c.json(sticker, 201)
  })
  // Your own, or any on a post of yours.
  .delete('/stickers/:id', async (c) => {
    const me = c.get('me')
    const [row] = await sql<{ post_id: string; day: string; author_id: string }[]>`
      delete from stickers s using posts p where s.id = ${c.req.param('id')} and p.id = s.post_id and (s.user_id = ${me} or p.author_id = ${me}) returning s.post_id, p.day, p.author_id`
    if (!row) return fail(404, 'That sticker already came off.')
    send([...new Set([me, ...(await audienceOf(row.author_id))])], { t: 'sticker-gone', postId: row.post_id, day: row.day, id: c.req.param('id') })
    return c.body(null, 204)
  })
  .get('/posts/:id/comments', async (c) => {
    const post = await openPost(c.get('me'), c.req.param('id'))
    return c.json(await commentsView(await sql<Parameters<typeof commentsView>[0]>`
      select id, author_id, body, created_at from (select * from comments where post_id = ${post.id} and not are_apart(${c.get('me')}, author_id) order by created_at desc limit 200) c order by created_at`))
  })
  .post('/posts/:id/comments', async (c) => {
    const me = c.get('me')
    if (!(await allow(`comment:${me}`, 40, 60))) fail(429, 'Slow down a little.')
    const post = await openPost(me, c.req.param('id'))
    const input = await is.read(c, z.object({ body: is.words(500).pipe(z.string().min(1, 'Say something first.')) }))
    const rows = await sql<Parameters<typeof commentsView>[0]>`insert into comments (id, post_id, author_id, body) values (${newId()}, ${post.id}, ${me}, ${input.body}) returning id, author_id, body, created_at`
    const [comment] = await commentsView(rows)
    send([...new Set([me, ...(await audienceOf(post.author.id))])], { t: 'comment', postId: post.id, comment })
    await tell(post.author.id, 'comment', { actor: me, post: post.id, detail: input.body })
    return c.json(comment, 201)
  })
  .delete('/comments/:id', async (c) => {
    const me = c.get('me')
    const [row] = await sql<{ post_id: string; author_id: string }[]>`
      delete from comments x using posts p where x.id = ${c.req.param('id')} and p.id = x.post_id and (x.author_id = ${me} or p.author_id = ${me} or ${c.get('session').role === 'admin'}) returning x.post_id, p.author_id`
    if (!row) return fail(404, 'That comment is already gone.')
    send([...new Set([me, ...(await audienceOf(row.author_id))])], { t: 'comment-gone', postId: row.post_id, id: c.req.param('id') })
    return c.body(null, 204)
  })
  .post('/posts/:id/vote', async (c) => {
    const me = c.get('me')
    const post = await openPost(me, c.req.param('id'))
    const input = await is.read(c, z.object({ choice: z.number().int().min(0).max(3) }))
    if (!post.poll || !post.poll.options[input.choice]) return fail(400, 'That is not one of the answers.')
    await sql`insert into votes (post_id, user_id, choice) values (${post.id}, ${me}, ${input.choice}) on conflict (post_id, user_id) do update set choice = excluded.choice`
    const options = await pollTally(post.id, post.poll.options.map((o) => o.text))
    send([...new Set([me, ...(await audienceOf(post.author.id))])], { t: 'poll', postId: post.id, day: post.day, options })
    if (post.poll.mine === null) await tell(post.author.id, 'vote', { actor: me, post: post.id, detail: options[input.choice].text })
    return c.json(await postFor(me, post.id))
  })
  .get('/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 60).replace(/[\\%_]/g, '\\$&')
    if (!q) return c.json([])
    const rows = await sql<PostRow[]>`
      select ${POST_COLUMNS} from posts p where p.opened and may_see(${c.get('me')}, p.author_id, p.audience) and (p.body ilike ${'%' + q + '%'} or p.place ilike ${'%' + q + '%'}) order by p.id desc limit 12`
    return c.json(await postsView(c.get('me'), rows))
  })

/** Opens the capsules whose time has come. */
export async function openCapsules() {
  const rows = await sql<{ id: string; author_id: string; day: string; audience: string }[]>`update posts set opened = true where not opened and opens_at <= now() returning id, author_id, day, audience`
  for (const post of rows) {
    const friends = await audienceOf(post.author_id)
    send(post.audience === 'everyone' ? 'all' : friends, { t: 'post', id: post.id, day: post.day, authorId: post.author_id })
    await Promise.all(friends.map((id) => tell(id, 'capsule', { actor: id === post.author_id ? null : post.author_id, post: post.id })))
  }
}
