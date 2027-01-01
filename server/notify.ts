import * as webpush from 'web-push'
import type { ActivityKind } from '../shared/types'
import { send } from './bus'
import { newId, sql } from './db'
import { PUSH_CONTACT } from './env'
import { activityView } from './views'

/** The keys web push signs with. Made once, on the first start, and kept in the database. */
async function keys() {
  const fresh = webpush.generateVAPIDKeys()
  await sql`insert into config (key, value) values ('push', ${sql.json(fresh)}) on conflict do nothing`
  const [row] = await sql<{ value: typeof fresh }[]>`select value from config where key = 'push'`
  return row.value
}
let ready: Promise<string> | undefined
export const pushKey = () =>
  (ready ??= keys().then(({ publicKey, privateKey }) => {
    webpush.setVapidDetails(PUSH_CONTACT, publicKey, privateKey)
    return publicKey
  }))

export async function push(userId: string, note: { title: string; body: string; url: string; tag?: string }) {
  await pushKey()
  const targets = await sql<{ endpoint: string; keys: { p256dh: string; auth: string } }[]>`select endpoint, keys from push_targets where user_id = ${userId}`
  await Promise.all(
    targets.map((target) =>
      webpush.sendNotification(target, JSON.stringify(note), { TTL: 86400, timeout: 8000 }).catch(async (error: { statusCode?: number }) => {
        // The browser threw this subscription away.
        if (error.statusCode === 404 || error.statusCode === 410) await sql`delete from push_targets where endpoint = ${target.endpoint}`
      }),
    ),
  )
}

const SAYS: Record<ActivityKind, (who: string, detail: string) => string> = {
  sticker: (who) => `${who} stuck something on your post`,
  comment: (who, detail) => `${who}: ${detail}`,
  friend_ask: (who) => `${who} wants to be friends`,
  friend_yes: (who) => `you and ${who} are friends now`,
  boop: (who) => `${who} booped you`,
  capsule: () => 'a capsule just opened',
  vote: (who, detail) => `${who} picked “${detail}”`,
}

/** Writes one line in someone's activity, shows it to them if they are here, and pushes it if not. */
export async function tell(userId: string, kind: ActivityKind, { actor = null, post = null, detail = '' }: { actor?: string | null; post?: string | null; detail?: string } = {}) {
  if (userId === actor) return
  const rows = await sql<{ id: string; actor_id: string | null; kind: string; post_id: string | null; detail: string; created_at: Date; read: boolean }[]>`
    insert into activity (id, user_id, actor_id, kind, post_id, detail) values (${newId()}, ${userId}, ${actor}, ${kind}, ${post}, ${detail.slice(0, 200)})
    returning id, actor_id, kind, post_id, detail, created_at, false as read`
  const [activity] = await activityView([...rows])
  send([userId], { t: 'activity', activity })
  const who = activity.person?.name ?? 'someone'
  void push(userId, { title: '2027', body: SAYS[kind](who, detail), url: post ? `/p/${post}` : activity.person ? `/u/${activity.person.username}` : '/', tag: `${kind}:${post ?? actor}` }).catch(() => {})
}
