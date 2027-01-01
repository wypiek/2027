import type { Day } from './days'
import type { Face } from './face'
import type { StickerId } from './stickers'

export type Person = {
  id: string
  username: string
  name: string
  face: Face
  /** A photo in place of the drawn face. */
  photo: string | null
  status: string
  online: boolean
}

/** What two people are to each other, from the viewer's side. */
export type Relation = 'self' | 'friends' | 'asked' | 'asks' | 'none' | 'blocked'

export type GhostMode = 'live' | 'fuzzy' | 'ghost'
export type Settings = {
  theme: 'auto' | 'light' | 'dark'
  sounds: boolean
  motion: 'full' | 'calm'
  ghost: GhostMode
}
export const DEFAULT_SETTINGS: Settings = { theme: 'auto', sounds: true, motion: 'full', ghost: 'ghost' }

export type Me = Person & { bio: string; role: 'member' | 'admin'; settings: Settings; createdAt: string; unread: { chats: number; activity: number } }

export type Media = {
  id: string
  kind: 'image' | 'audio'
  url: string
  width: number | null
  height: number | null
  /** The picture's average colour, shown until it loads. */
  color: string | null
  /** Seconds, for audio. */
  duration: number | null
  /** 48 loudness values from 0 to 1, for audio. */
  peaks: number[] | null
}

export type PostKind = 'photo' | 'words' | 'voice' | 'poll'
export type Audience = 'friends' | 'everyone'
export type Sticker = { id: string; sticker: StickerId; x: number; y: number; turn: number; size: number; by: Person }
export type PollOption = { text: string; votes: number }

export type Post = {
  id: string
  kind: PostKind
  author: Person
  day: Day
  body: string
  tone: string
  media: Media[]
  audience: Audience
  place: { name: string; lat: number | null; lng: number | null } | null
  poll: { options: PollOption[]; total: number; mine: number | null } | null
  stickers: Sticker[]
  comments: number
  createdAt: string
  /** Set on a capsule: when it opens. */
  opensAt: string | null
  /** A capsule that has not opened yet carries nothing but who sealed it and when it opens. */
  sealed: boolean
}

export type Comment = { id: string; author: Person; body: string; createdAt: string }

export type Calendar = Record<Day, { posts: number; sealed: number }>

export type Profile = {
  person: Person
  bio: string
  relation: Relation
  joinedAt: string
  friends: Person[]
  friendCount: number
  postCount: number
  /** One entry per day this person posted on, with a picture to stand for it. */
  year: Record<Day, { posts: number; cover: string | null; sealed: number }>
}

export type MessageKind = 'text' | 'photo' | 'voice' | 'post' | 'boop' | 'note'
export type Message = {
  id: string
  chatId: string
  kind: MessageKind
  author: Person
  body: string
  media: Media | null
  post: Post | null
  replyTo: { id: string; author: string; body: string } | null
  reactions: { emoji: string; by: string[] }[]
  createdAt: string
  removed: boolean
}

export type Chat = {
  id: string
  group: boolean
  title: string
  people: Person[]
  last: { body: string; kind: MessageKind; authorId: string; at: string } | null
  unread: number
  muted: boolean
  /** When each other person last read, so "seen" can sit under the right message. */
  reads: Record<string, string>
}

export type Spot = {
  person: Person
  lat: number
  lng: number
  /** True when the place is only roughly right, because they chose that. */
  fuzzy: boolean
  battery: number | null
  charging: boolean
  since: string
  updatedAt: string
}
export type MapPost = { id: string; author: Person; lat: number; lng: number; place: string; cover: string | null; tone: string; kind: PostKind; createdAt: string }

export type ActivityKind = 'sticker' | 'comment' | 'friend_ask' | 'friend_yes' | 'boop' | 'capsule' | 'vote'
export type Activity = {
  id: string
  kind: ActivityKind
  person: Person | null
  postId: string | null
  detail: string
  createdAt: string
  read: boolean
}

export type Report = { id: string; reason: string; note: string; createdAt: string; by: Person; about: Person | null; post: Post | null }

/** Everything the server pushes. */
export type ServerEvent =
  | { t: 'hello'; online: string[] }
  | { t: 'presence'; id: string; online: boolean }
  | { t: 'post'; id: string; day: Day; authorId: string }
  | { t: 'post-gone'; id: string; day: Day }
  | { t: 'sticker'; postId: string; day: Day; sticker: Sticker }
  | { t: 'sticker-gone'; postId: string; day: Day; id: string }
  | { t: 'comment'; postId: string; comment: Comment }
  | { t: 'comment-gone'; postId: string; id: string }
  | { t: 'poll'; postId: string; day: Day; options: PollOption[] }
  | { t: 'message'; message: Message }
  | { t: 'message-change'; message: Message }
  | { t: 'read'; chatId: string; userId: string; at: string }
  | { t: 'typing'; chatId: string; userId: string; on: boolean }
  | { t: 'here'; chatId: string; ids: string[] }
  | { t: 'chats' }
  | { t: 'spot'; spot: Spot }
  | { t: 'spot-gone'; id: string }
  | { t: 'boop'; from: Person }
  | { t: 'activity'; activity: Activity }
  | { t: 'friends' }

export type ClientEvent = { t: 'ping' } | { t: 'typing'; chatId: string; on: boolean } | { t: 'here'; chatId: string | null }
