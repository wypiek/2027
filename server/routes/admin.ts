import { Hono } from 'hono'
import { z } from 'zod'
import type { Report } from '../../shared/types'
import { type Env, fail, requireUser } from '../auth'
import { sql } from '../db'
import * as is from '../input'
import { peopleFor, POST_COLUMNS, type PostRow, postsView } from '../views'
import { removePost } from './posts'

export const admin = new Hono<Env>()
  .use(requireUser)
  .use(async (c, next) => {
    if (c.get('session').role !== 'admin') fail(404, 'Nothing here.')
    await next()
  })
  .get('/reports', async (c) => {
    const rows = await sql<{ id: string; by_id: string; about_id: string | null; post_id: string | null; reason: string; note: string; created_at: Date }[]>`select * from reports where closed_at is null order by created_at limit 100`
    const posts = await sql<PostRow[]>`select ${POST_COLUMNS} from posts p where id = any(${rows.flatMap((r) => r.post_id ?? [])})`
    const [people, views] = await Promise.all([peopleFor(rows.flatMap((r) => [r.by_id, ...(r.about_id ? [r.about_id] : [])])), postsView(c.get('me'), [...posts])])
    return c.json(rows.map((r): Report => ({ id: r.id, reason: r.reason, note: r.note, createdAt: r.created_at.toISOString(), by: people.get(r.by_id)!, about: people.get(r.about_id ?? '') ?? null, post: views.find((p) => p.id === r.post_id) ?? null })))
  })
  .post('/reports/:id', async (c) => {
    const input = await is.read(c, z.object({ action: z.enum(['remove', 'keep']) }))
    const [report] = await sql<{ post_id: string | null }[]>`update reports set closed_at = now() where id = ${c.req.param('id')} returning post_id`
    if (!report) return fail(404, 'That report is already closed.')
    if (input.action === 'remove' && report.post_id) {
      const [post] = await sql<{ author_id: string; media_ids: string[]; day: string }[]>`select author_id, media_ids, day from posts where id = ${report.post_id}`
      if (post) await removePost(report.post_id, post)
    }
    return c.body(null, 204)
  })
