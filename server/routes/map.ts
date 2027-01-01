import { Hono } from 'hono'
import { z } from 'zod'
import type { MapPost } from '../../shared/types'
import { send } from '../bus'
import { type Env, fail, requireUser } from '../auth'
import { sql } from '../db'
import * as is from '../input'
import { friendIds, mediaFor, peopleFor, type PostRow, POST_COLUMNS, type SpotRow, spotsView } from '../views'

const SPOT = sql`s.user_id, s.lat, s.lng, s.battery, s.charging, s.since, s.updated_at, u.settings->>'ghost' as ghost`

export const map = new Hono<Env>()
  .use(requireUser)
  .get('/map', async (c) => {
    const me = c.get('me')
    const ids = [me, ...(await friendIds(me))]
    const [spots, posts] = await Promise.all([
      // After two days without a word, a spot says nothing about where someone is.
      sql<SpotRow[]>`select ${SPOT} from spots s join users u on u.id = s.user_id where s.user_id = any(${ids}) and s.updated_at > now() - interval '2 days'`,
      sql<PostRow[]>`select ${POST_COLUMNS} from posts p where p.author_id = any(${ids}) and p.opened and p.lat is not null and p.created_at > now() - interval '14 days' order by p.id desc limit 120`,
    ])
    const [people, media] = await Promise.all([peopleFor(posts.map((p) => p.author_id)), mediaFor(posts.flatMap((p) => p.media_ids.slice(0, 1)))])
    return c.json({
      spots: await spotsView(spots, me),
      posts: posts.map((p): MapPost => {
        const cover = p.kind === 'photo' ? media.get(p.media_ids[0]) : undefined
        return { id: p.id, author: people.get(p.author_id)!, lat: p.lat!, lng: p.lng!, place: p.place ?? '', tone: p.tone, kind: p.kind, createdAt: p.created_at.toISOString(), cover: cover ? cover.url.replace(/\.webp$/, '.s.webp') : null }
      }),
    })
  })
  .put('/spot', async (c) => {
    const me = c.get('me')
    const input = await is.read(c, z.object({ lat: is.lat, lng: is.lng, battery: z.number().min(0).max(1).nullable().default(null), charging: z.boolean().default(false) }))
    const [user] = await sql<{ ghost: string | null }[]>`select settings->>'ghost' as ghost from users where id = ${me}`
    if ((user.ghost ?? 'ghost') === 'ghost') fail(403, 'You are in ghost mode.')
    // "Since" starts over once they have moved more than about 150 metres.
    await sql`
      insert into spots as s (user_id, lat, lng, battery, charging) values (${me}, ${input.lat}, ${input.lng}, ${input.battery}, ${input.charging})
      on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, battery = excluded.battery, charging = excluded.charging, updated_at = now(),
        since = case when sqrt(power((s.lat - excluded.lat) * 111, 2) + power((s.lng - excluded.lng) * 111 * cos(radians(s.lat)), 2)) > 0.15 then now() else s.since end`
    const rows = await sql<SpotRow[]>`select ${SPOT} from spots s join users u on u.id = s.user_id where s.user_id = ${me}`
    const [forMe] = await spotsView([...rows], me)
    const [forFriends] = await spotsView([...rows], '')
    send(await friendIds(me), { t: 'spot', spot: forFriends })
    return c.json(forMe)
  })
