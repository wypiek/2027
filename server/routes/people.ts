import { Hono } from 'hono'
import { z } from 'zod'
import type { Day } from '../../shared/days'
import type { Profile, Relation } from '../../shared/types'
import { allow, send } from '../bus'
import { type Env, fail, requireUser } from '../auth'
import { newId, sql } from '../db'
import * as is from '../input'
import { tell } from '../notify'
import { activityView, friendIds, peopleFor, POST_COLUMNS, type PostRow, postsView, relationTo } from '../views'

async function known(id: string) {
  const [row] = await sql<{ id: string }[]>`select id from users where id = ${id}`
  return row?.id ?? fail(404, 'We cannot find that person.')
}
/** People in the order of their ids, each with what they are to the viewer. */
async function related(me: string, ids: string[]) {
  const [people, relations] = await Promise.all([peopleFor(ids), Promise.all(ids.map((id) => relationTo(me, id)))])
  return ids.flatMap((id, i) => (people.has(id) ? [{ ...people.get(id)!, relation: relations[i] }] : []))
}

export const people = new Hono<Env>()
  .use(requireUser)
  .get('/friends', async (c) => {
    const people = [...(await peopleFor(await friendIds(c.get('me')))).values()]
    return c.json(people.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name)))
  })
  .get('/people', async (c) => {
    const me = c.get('me')
    const q = (c.req.query('q') ?? '').trim().toLowerCase().replace(/^@/, '').replace(/[\\%_]/g, '\\$&').slice(0, 40)
    const rows = q
      ? await sql<{ id: string }[]>`
          select id from users u where (username like ${q + '%'} or lower(name) like ${'%' + q + '%'}) and id <> ${me} and not are_apart(${me}, id)
          order by are_friends(${me}, id) desc, username = ${q} desc, username like ${q + '%'} desc, name limit 20`
      : // Friends of friends first, then whoever has been around lately.
        await sql<{ id: string }[]>`
          with mine as (select case when a = ${me} then b else a end as id from friendships where (a = ${me} or b = ${me}))
          select u.id from users u
          left join friendships f on (f.a = u.id or f.b = u.id) and f.accepted_at is not null and (case when f.a = u.id then f.b else f.a end) in (select id from mine)
          where u.id <> ${me} and u.id not in (select id from mine) and not are_apart(${me}, u.id)
          group by u.id order by count(f.a) desc, u.created_at desc limit 12`
    return c.json(await related(me, rows.map((r) => r.id)))
  })
  .get('/asks', async (c) => {
    const me = c.get('me')
    const rows = await sql<{ id: string }[]>`select asked_by as id from friendships where (a = ${me} or b = ${me}) and asked_by <> ${me} and accepted_at is null order by created_at desc limit 50`
    return c.json(await related(me, rows.map((r) => r.id)))
  })
  // Asks someone to be friends, or says yes when they asked first.
  .post('/friends/:id', async (c) => {
    const me = c.get('me')
    const other = await known(c.req.param('id'))
    if (me === other) fail(400, 'You are already your own friend.')
    if (!(await allow(`ask:${me}`, 60, 3600))) fail(429, 'That is a lot of new friends at once. Try again later.')
    const [apart] = await sql<{ yes: boolean }[]>`select are_apart(${me}, ${other}) as yes`
    if (apart.yes) fail(403, 'You cannot be friends with this person.')
    const [row] = await sql<{ asked_by: string; accepted_at: Date | null; fresh: boolean }[]>`
      insert into friendships (a, b, asked_by) values (least(${me}::text, ${other}::text), greatest(${me}::text, ${other}::text), ${me})
      on conflict (a, b) do update set accepted_at = case when friendships.asked_by <> ${me} then coalesce(friendships.accepted_at, now()) else friendships.accepted_at end
      returning asked_by, accepted_at, (xmax = 0) as fresh`
    if (row.fresh) await tell(other, 'friend_ask', { actor: me })
    else if (row.accepted_at && Date.now() - row.accepted_at.getTime() < 5000 && row.asked_by === other) await tell(other, 'friend_yes', { actor: me })
    send([me, other], { t: 'friends' })
    return c.json({ relation: await relationTo(me, other) })
  })
  .delete('/friends/:id', async (c) => {
    const me = c.get('me')
    const other = c.req.param('id')
    await sql`delete from friendships where a = least(${me}::text, ${other}::text) and b = greatest(${me}::text, ${other}::text)`
    await sql`delete from activity where kind = 'friend_ask' and ((user_id = ${me} and actor_id = ${other}) or (user_id = ${other} and actor_id = ${me}))`
    send([me], { t: 'spot-gone', id: other })
    send([other], { t: 'spot-gone', id: me })
    send([me, other], { t: 'friends' })
    return c.json({ relation: await relationTo(me, other) })
  })
  .post('/blocks/:id', async (c) => {
    const me = c.get('me')
    const other = await known(c.req.param('id'))
    if (me === other) fail(400, 'You cannot block yourself.')
    await sql.begin(async (tx) => {
      await tx`insert into blocks (user_id, blocked_id) values (${me}, ${other}) on conflict do nothing`
      await tx`delete from friendships where a = least(${me}::text, ${other}::text) and b = greatest(${me}::text, ${other}::text)`
      await tx`delete from activity where (user_id = ${me} and actor_id = ${other}) or (user_id = ${other} and actor_id = ${me})`
    })
    send([me], { t: 'spot-gone', id: other })
    send([other], { t: 'spot-gone', id: me })
    send([me, other], { t: 'friends' })
    return c.json({ relation: 'blocked' satisfies Relation })
  })
  .delete('/blocks/:id', async (c) => {
    await sql`delete from blocks where user_id = ${c.get('me')} and blocked_id = ${c.req.param('id')}`
    return c.json({ relation: await relationTo(c.get('me'), c.req.param('id')) })
  })
  .get('/blocks', async (c) => {
    const rows = await sql<{ id: string }[]>`select blocked_id as id from blocks where user_id = ${c.get('me')}`
    return c.json([...(await peopleFor(rows.map((r) => r.id))).values()])
  })
  .post('/boop/:id', async (c) => {
    const me = c.get('me')
    const other = await known(c.req.param('id'))
    const [pair] = await sql<{ friends: boolean }[]>`select are_friends(${me}, ${other}) as friends`
    if (!pair.friends) fail(403, 'You can only boop friends.')
    if (!(await allow(`boop:${me}:${other}`, 12, 60))) fail(429, 'Easy. Give them a second.')
    send([other], { t: 'boop', from: (await peopleFor([me])).get(me)! })
    // A burst of boops is one line in their activity, not twelve.
    if (await allow(`boop-note:${me}:${other}`, 1, 600)) await tell(other, 'boop', { actor: me })
    return c.body(null, 204)
  })
  .get('/u/:username', async (c) => {
    const me = c.get('me')
    const [user] = await sql<{ id: string; bio: string; created_at: Date; hidden: boolean }[]>`
      select id, bio, created_at, exists (select 1 from blocks where user_id = users.id and blocked_id = ${me}) as hidden from users where username = ${c.req.param('username').toLowerCase()}`
    if (!user || user.hidden) return fail(404, 'We cannot find that person.')
    const [relation, friends, days, [count]] = await Promise.all([
      relationTo(me, user.id),
      friendIds(user.id),
      sql<{ day: Day; posts: number; sealed: number; cover: string | null }[]>`
        select p.day, count(*) filter (where p.opened)::int as posts, count(*) filter (where not p.opened)::int as sealed,
          min(m.id) filter (where p.opened) as cover
        from posts p left join media m on m.id = p.media_ids[1] and m.kind = 'image'
        where p.author_id = ${user.id} and may_see(${me}, p.author_id, p.audience) group by p.day`,
      sql<{ n: number }[]>`select count(*)::int as n from posts p where p.author_id = ${user.id} and p.opened and may_see(${me}, p.author_id, p.audience)`,
    ])
    const people = await peopleFor([user.id, ...friends])
    const profile: Profile = {
      person: people.get(user.id)!, bio: user.bio, relation, joinedAt: user.created_at.toISOString(),
      friends: friends.flatMap((id) => people.get(id) ?? []).slice(0, 60), friendCount: friends.length, postCount: count.n,
      year: Object.fromEntries(days.map((d) => [d.day, { posts: d.posts, sealed: d.sealed, cover: d.cover ? `/media/${d.cover}.s.webp` : null }])),
    }
    return c.json(profile)
  })
  .get('/u/:username/posts', async (c) => {
    const me = c.get('me')
    const before = c.req.query('before')
    const rows = await sql<PostRow[]>`
      select ${POST_COLUMNS} from posts p join users u on u.id = p.author_id
      where u.username = ${c.req.param('username').toLowerCase()} and may_see(${me}, p.author_id, p.audience) and p.opened ${before ? sql`and p.id < ${before}` : sql``}
      order by p.id desc limit 24`
    return c.json(await postsView(me, rows))
  })
  .get('/activity', async (c) => {
    const me = c.get('me')
    const rows = await sql<Parameters<typeof activityView>[0]>`
      select a.id, a.actor_id, a.kind, a.post_id, a.detail, a.created_at, a.created_at <= u.activity_read_at as read
      from activity a join users u on u.id = a.user_id where a.user_id = ${me} order by a.created_at desc limit 80`
    return c.json(await activityView(rows))
  })
  .post('/activity/read', async (c) => {
    await sql`update users set activity_read_at = now() where id = ${c.get('me')}`
    return c.body(null, 204)
  })
  .post('/reports', async (c) => {
    const me = c.get('me')
    if (!(await allow(`report:${me}`, 30, 3600))) fail(429, 'We have plenty to look at. Try again later.')
    const input = await is.read(c, z.object({ postId: z.string().optional(), personId: z.string().optional(), reason: z.enum(['spam', 'mean', 'unsafe', 'other']), note: is.words(500).default('') }))
    const [post] = input.postId ? await sql<{ author_id: string }[]>`select author_id from posts where id = ${input.postId}` : []
    const about = post?.author_id ?? (input.personId ? await known(input.personId) : null)
    if (!about) return fail(400, 'Report what?')
    await sql`insert into reports (id, by_id, about_id, post_id, reason, note) values (${newId()}, ${me}, ${about}, ${post ? input.postId! : null}, ${input.reason}, ${input.note})`
    return c.body(null, 204)
  })
