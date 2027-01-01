import type { Activity, Audience, Chat, Comment, GhostMode, Me, Media, Message, MessageKind, Person, Post, PostKind, Relation, Settings, Spot, Sticker } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/types'
import type { Day } from '../shared/days'
import type { Face } from '../shared/face'
import type { StickerId } from '../shared/stickers'
import { isOnline } from './bus'
import { sql } from './db'

type UserRow = { id: string; username: string; name: string; face: Face; status: string; photo_id: string | null }
export type MediaRow = { id: string; kind: 'image' | 'audio'; ext: string; width: number | null; height: number | null; color: string | null; duration: number | null; peaks: number[] | null }

export const mediaView = (m: MediaRow): Media => ({
  id: m.id, kind: m.kind, url: `/media/${m.id}.${m.ext}`, width: m.width, height: m.height, color: m.color, duration: m.duration, peaks: m.peaks,
})
export async function mediaFor(ids: string[]) {
  if (!ids.length) return new Map<string, Media>()
  const rows = await sql<MediaRow[]>`select id, kind, ext, width, height, color, duration, peaks from media where id = any(${ids})`
  return new Map(rows.map((m) => [m.id, mediaView(m)]))
}

export async function peopleFor(ids: Iterable<string>) {
  const unique = [...new Set(ids)]
  const out = new Map<string, Person>()
  if (!unique.length) return out
  const [rows, online] = await Promise.all([
    sql<UserRow[]>`select id, username, name, face, status, photo_id from users where id = any(${unique})`,
    isOnline(unique),
  ])
  for (const u of rows)
    out.set(u.id, { id: u.id, username: u.username, name: u.name, face: u.face, status: u.status, photo: u.photo_id ? `/media/${u.photo_id}.s.webp` : null, online: online.has(u.id) })
  return out
}
export const personFor = async (id: string) => (await peopleFor([id])).get(id)!

export async function friendIds(me: string) {
  const rows = await sql<{ id: string }[]>`
    select case when a = ${me} then b else a end as id from friendships where (a = ${me} or b = ${me}) and accepted_at is not null`
  return rows.map((r) => r.id)
}

export async function relationTo(me: string, other: string): Promise<Relation> {
  if (me === other) return 'self'
  const [[pair], [block]] = await Promise.all([
    sql<{ asked_by: string; accepted_at: Date | null }[]>`select asked_by, accepted_at from friendships where a = least(${me}::text, ${other}::text) and b = greatest(${me}::text, ${other}::text)`,
    sql`select 1 from blocks where user_id = ${me} and blocked_id = ${other}`,
  ])
  if (block) return 'blocked'
  if (!pair) return 'none'
  return pair.accepted_at ? 'friends' : pair.asked_by === me ? 'asked' : 'asks'
}

export async function meView(id: string): Promise<Me> {
  const [[row], person] = await Promise.all([
    sql<{ bio: string; role: Me['role']; settings: Partial<Settings>; created_at: Date; chats: number; activity: number }[]>`
      select bio, role, settings, created_at,
        (select count(*)::int from chat_people cp where cp.user_id = u.id and not cp.muted
          and exists (select 1 from messages m where m.chat_id = cp.chat_id and m.created_at > cp.read_at and m.author_id <> u.id)) as chats,
        (select count(*)::int from activity a where a.user_id = u.id and a.created_at > u.activity_read_at) as activity
      from users u where id = ${id}`,
    personFor(id),
  ])
  return { ...person, bio: row.bio, role: row.role, settings: { ...DEFAULT_SETTINGS, ...row.settings }, createdAt: row.created_at.toISOString(), unread: { chats: row.chats, activity: row.activity } }
}

export type PostRow = {
  id: string; author_id: string; kind: PostKind; day: Day; body: string; tone: string; media_ids: string[]; audience: Audience
  place: string | null; lat: number | null; lng: number | null; options: string[] | null; opens_at: Date | null; opened: boolean; created_at: Date
}
export const POST_COLUMNS = sql`p.id, p.author_id, p.kind, p.day, p.body, p.tone, p.media_ids, p.audience, p.place, p.lat, p.lng, p.options, p.opens_at, p.opened, p.created_at`

export async function pollTally(postId: string, options: string[]) {
  const rows = await sql<{ choice: number; n: number }[]>`select choice, count(*)::int as n from votes where post_id = ${postId} group by choice`
  const votes = new Map(rows.map((r) => [r.choice, r.n]))
  return options.map((text, i) => ({ text, votes: votes.get(i) ?? 0 }))
}

type StickerRow = { id: string; post_id: string; user_id: string; sticker: StickerId; x: number; y: number; turn: number; size: number }
const stickerView = (s: StickerRow, by: Person): Sticker => ({ id: s.id, sticker: s.sticker, x: s.x, y: s.y, turn: s.turn, size: s.size, by })

export async function postsView(me: string | null, rows: PostRow[]): Promise<Post[]> {
  if (!rows.length) return []
  const open = rows.filter((p) => p.opened)
  const ids = open.map((p) => p.id)
  const polls = open.filter((p) => p.kind === 'poll').map((p) => p.id)
  const [stickers, comments, votes, mine, media] = await Promise.all([
    sql<StickerRow[]>`
      select id, post_id, user_id, sticker, x, y, turn, size from (
        select *, row_number() over (partition by post_id order by created_at desc) as n from stickers where post_id = any(${ids})
      ) s where n <= 80 order by created_at`,
    sql<{ post_id: string; n: number }[]>`select post_id, count(*)::int as n from comments where post_id = any(${ids}) group by post_id`,
    sql<{ post_id: string; choice: number; n: number }[]>`select post_id, choice, count(*)::int as n from votes where post_id = any(${polls}) group by post_id, choice`,
    sql<{ post_id: string; choice: number }[]>`select post_id, choice from votes where post_id = any(${polls}) and user_id = ${me ?? ''}`,
    mediaFor(open.flatMap((p) => p.media_ids)),
  ])
  const people = await peopleFor([...rows.map((p) => p.author_id), ...stickers.map((s) => s.user_id)])
  const commentCount = new Map(comments.map((c) => [c.post_id, c.n]))
  const myVote = new Map(mine.map((v) => [v.post_id, v.choice]))

  return rows.map((p) => {
    const base = {
      id: p.id, author: people.get(p.author_id)!, day: p.day, tone: p.tone, audience: p.audience,
      createdAt: p.created_at.toISOString(), opensAt: p.opens_at?.toISOString() ?? null,
    }
    if (!p.opened) return { ...base, kind: 'words', body: '', media: [], place: null, poll: null, stickers: [], comments: 0, sealed: true }
    const options = p.options?.map((text, i) => ({ text, votes: votes.find((v) => v.post_id === p.id && v.choice === i)?.n ?? 0 }))
    return {
      ...base, kind: p.kind, body: p.body, sealed: false,
      media: p.media_ids.flatMap((id) => media.get(id) ?? []),
      place: p.place ? { name: p.place, lat: p.lat, lng: p.lng } : null,
      poll: options ? { options, total: options.reduce((n, o) => n + o.votes, 0), mine: myVote.get(p.id) ?? null } : null,
      stickers: stickers.filter((s) => s.post_id === p.id && people.has(s.user_id)).map((s) => stickerView(s, people.get(s.user_id)!)),
      comments: commentCount.get(p.id) ?? 0,
    }
  })
}
/** A post, if this viewer may see it. */
export async function postFor(me: string | null, id: string): Promise<Post | null> {
  const rows = await sql<PostRow[]>`select ${POST_COLUMNS} from posts p where p.id = ${id} and ${me ? sql`may_see(${me}, p.author_id, p.audience)` : sql`p.audience = 'everyone'`}`
  return (await postsView(me, rows))[0] ?? null
}
/** Everyone a post's live changes go to: its author, and their friends. Strangers see them on the next load. */
export const audienceOf = async (authorId: string) => [authorId, ...(await friendIds(authorId))]

export async function commentsView(rows: { id: string; author_id: string; body: string; created_at: Date }[]): Promise<Comment[]> {
  const people = await peopleFor(rows.map((c) => c.author_id))
  return rows.map((c) => ({ id: c.id, author: people.get(c.author_id)!, body: c.body, createdAt: c.created_at.toISOString() }))
}

export type MessageRow = { id: string; chat_id: string; author_id: string; kind: MessageKind; body: string; media_id: string | null; post_id: string | null; reply_to: string | null; removed: boolean; created_at: Date }
export async function messagesView(me: string, rows: MessageRow[]): Promise<Message[]> {
  if (!rows.length) return []
  const [people, media, reactions, replies, posts] = await Promise.all([
    peopleFor(rows.map((m) => m.author_id)),
    mediaFor(rows.flatMap((m) => m.media_id ?? [])),
    sql<{ message_id: string; emoji: string; by: string[] }[]>`
      select message_id, emoji, array_agg(user_id) as by from message_reactions where message_id = any(${rows.map((m) => m.id)}) group by message_id, emoji order by min(user_id)`,
    sql<{ id: string; name: string; body: string; kind: MessageKind; removed: boolean }[]>`
      select m.id, u.name, m.body, m.kind, m.removed from messages m join users u on u.id = m.author_id where m.id = any(${rows.flatMap((m) => m.reply_to ?? [])})`,
    Promise.all([...new Set(rows.flatMap((m) => m.post_id ?? []))].map((id) => postFor(me, id))),
  ])
  return rows.map((m) => {
    const quoted = replies.find((r) => r.id === m.reply_to)
    return {
      id: m.id, chatId: m.chat_id, kind: m.kind, author: people.get(m.author_id)!, removed: m.removed,
      body: m.removed ? '' : m.body,
      media: m.removed || !m.media_id ? null : (media.get(m.media_id) ?? null),
      post: m.removed ? null : (posts.find((p) => p?.id === m.post_id) ?? null),
      replyTo: quoted ? { id: quoted.id, author: quoted.name, body: quoted.removed ? 'deleted' : quoted.body || quoted.kind } : null,
      reactions: m.removed ? [] : reactions.filter((r) => r.message_id === m.id).map((r) => ({ emoji: r.emoji, by: r.by })),
      createdAt: m.created_at.toISOString(),
    }
  })
}

export async function chatsView(me: string, only?: string): Promise<Chat[]> {
  const rows = await sql<{ id: string; is_group: boolean; title: string; muted: boolean; unread: number; last_body: string | null; last_kind: MessageKind | null; last_author: string | null; last_removed: boolean | null; last_made: Date | null }[]>`
    select c.id, c.is_group, c.title, cp.muted,
      (select count(*)::int from messages m where m.chat_id = c.id and m.created_at > cp.read_at and m.author_id <> ${me}) as unread,
      l.body as last_body, l.kind as last_kind, l.author_id as last_author, l.removed as last_removed, l.created_at as last_made
    from chat_people cp join chats c on c.id = cp.chat_id
    left join lateral (select * from messages m where m.chat_id = c.id order by m.created_at desc limit 1) l on true
    where cp.user_id = ${me} ${only ? sql`and c.id = ${only}` : sql``}
    order by c.last_at desc limit 200`
  const members = await sql<{ chat_id: string; user_id: string; read_at: Date }[]>`
    select chat_id, user_id, read_at from chat_people where chat_id = any(${rows.map((r) => r.id)}) order by joined_at`
  const people = await peopleFor(members.map((m) => m.user_id))
  return rows.map((c) => {
    const others = members.filter((m) => m.chat_id === c.id && m.user_id !== me && people.has(m.user_id))
    return {
      id: c.id, group: c.is_group, muted: c.muted, unread: c.unread,
      title: c.title || others.map((m) => people.get(m.user_id)!.name.split(' ')[0]).join(', ') || 'just you',
      people: others.map((m) => people.get(m.user_id)!),
      last: c.last_made ? { body: c.last_removed ? 'deleted a message' : c.last_body!, kind: c.last_kind!, authorId: c.last_author!, at: c.last_made.toISOString() } : null,
      reads: Object.fromEntries(others.map((m) => [m.user_id, m.read_at.toISOString()])),
    }
  })
}

export type SpotRow = { user_id: string; lat: number; lng: number; battery: number | null; charging: boolean; since: Date; updated_at: Date; ghost: GhostMode | null }
/** A fuzzy spot is moved to the middle of a cell about 3 km wide, so no number of looks narrows it down. */
const blur = (n: number) => Math.round(n / 0.03) * 0.03
export async function spotsView(rows: SpotRow[], me: string): Promise<Spot[]> {
  const people = await peopleFor(rows.map((r) => r.user_id))
  return rows.map((s) => {
    const fuzzy = s.ghost === 'fuzzy'
    const hide = fuzzy && s.user_id !== me
    return {
      person: people.get(s.user_id)!, fuzzy, lat: hide ? blur(s.lat) : s.lat, lng: hide ? blur(s.lng) : s.lng,
      battery: s.battery, charging: s.charging, since: s.since.toISOString(), updatedAt: s.updated_at.toISOString(),
    }
  })
}

export async function activityView(rows: { id: string; actor_id: string | null; kind: string; post_id: string | null; detail: string; created_at: Date; read: boolean }[]): Promise<Activity[]> {
  const people = await peopleFor(rows.flatMap((a) => a.actor_id ?? []))
  return rows.map((a) => ({ id: a.id, kind: a.kind as Activity['kind'], person: a.actor_id ? (people.get(a.actor_id) ?? null) : null, postId: a.post_id, detail: a.detail, createdAt: a.created_at.toISOString(), read: a.read }))
}
