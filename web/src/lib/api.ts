import { QueryClient } from '@tanstack/react-query'
import type { Day } from '@shared/days'
import type { Face } from '@shared/face'
import type { StickerId } from '@shared/stickers'
import type { Activity, Audience, Calendar, Chat, Comment, GhostMode, MapPost, Me, Media, Message, MessageKind, Person, Post, PostKind, Profile, Relation, Report, Settings, Spot, Sticker } from '@shared/types'

/** A request the server turned down, in words fit to show. */
export class Refused extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}
async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const form = body instanceof FormData
  const response = await fetch(`/api${path}`, {
    method, signal, credentials: 'same-origin',
    headers: body && !form ? { 'content-type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  }).catch((error) => {
    if (signal?.aborted) throw error
    throw new Refused('You seem to be offline. Try that again in a moment.', 0)
  })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Refused(data?.error ?? 'Something broke on our side. Try that again.', response.status)
  return data as T
}
const get = <T>(path: string, signal?: AbortSignal) => call<T>('GET', path, undefined, signal)
const post = <T = void>(path: string, body: unknown = {}) => call<T>('POST', path, body)

export type Scope = Audience
export type Related = Person & { relation: Relation }
export type NewPost = { kind: PostKind; day: Day; body: string; tone: string; mediaIds: string[]; audience: Audience; place: { name: string; lat: number | null; lng: number | null } | null; options?: string[]; opensAt: string | null }
export type Device = { id: string; agent: string; createdAt: string; seenAt: string; here: boolean }

export const api = {
  options: () => get<{ invite: boolean }>('/auth/options'),
  taken: (username: string, signal?: AbortSignal) => get<{ taken: boolean }>(`/auth/taken/${encodeURIComponent(username)}`, signal),
  join: (input: { name: string; username: string; password: string; face: Face; invite?: string }) => post<Me>('/auth/join', input),
  login: (username: string, password: string) => post<Me>('/auth/login', { username, password }),
  logout: () => post('/auth/logout'),

  me: () => get<Me>('/me'),
  change: (input: Partial<{ name: string; bio: string; status: string; face: Face; photoId: string | null; settings: Partial<Settings> }>) => call<Me>('PATCH', '/me', input),
  password: (current: string, next: string) => post('/me/password', { current, next }),
  devices: () => get<Device[]>('/me/sessions'),
  dropDevice: (id: string) => call('DELETE', `/me/sessions/${id}`),
  leave: (password: string) => call('DELETE', '/me', { password }),
  pushKey: () => get<{ key: string }>('/me/push-key'),
  pushOn: (target: PushSubscriptionJSON) => post('/me/push', { endpoint: target.endpoint, keys: target.keys }),
  pushOff: (endpoint: string) => post('/me/push/off', { endpoint }),

  calendar: (scope: Scope) => get<Calendar>(`/calendar?scope=${scope}`),
  day: (day: Day, scope: Scope, before?: string) => get<{ posts: Post[]; more: boolean }>(`/days/${day}?scope=${scope}${before ? `&before=${before}` : ''}`),
  post: (id: string) => get<Post>(`/posts/${id}`),
  publish: (input: NewPost) => post<Post>('/posts', input),
  unpublish: (id: string) => call('DELETE', `/posts/${id}`),
  stick: (postId: string, input: { sticker: StickerId; x: number; y: number; turn: number; size: number }) => post<Sticker>(`/posts/${postId}/stickers`, input),
  peel: (id: string) => call('DELETE', `/stickers/${id}`),
  comments: (postId: string) => get<Comment[]>(`/posts/${postId}/comments`),
  comment: (postId: string, body: string) => post<Comment>(`/posts/${postId}/comments`, { body }),
  uncomment: (id: string) => call('DELETE', `/comments/${id}`),
  vote: (postId: string, choice: number) => post<Post>(`/posts/${postId}/vote`, { choice }),
  search: (q: string, signal?: AbortSignal) => get<Post[]>(`/search?q=${encodeURIComponent(q)}`, signal),

  profile: (username: string) => get<Profile>(`/u/${encodeURIComponent(username)}`),
  postsBy: (username: string, before?: string) => get<Post[]>(`/u/${encodeURIComponent(username)}/posts${before ? `?before=${before}` : ''}`),
  friends: () => get<Person[]>('/friends'),
  asks: () => get<Related[]>('/asks'),
  people: (q: string, signal?: AbortSignal) => get<Related[]>(`/people?q=${encodeURIComponent(q)}`, signal),
  befriend: (id: string) => post<{ relation: Relation }>(`/friends/${id}`),
  unfriend: (id: string) => call<{ relation: Relation }>('DELETE', `/friends/${id}`),
  block: (id: string) => post<{ relation: Relation }>(`/blocks/${id}`),
  unblock: (id: string) => call<{ relation: Relation }>('DELETE', `/blocks/${id}`),
  blocked: () => get<Person[]>('/blocks'),
  boop: (id: string) => post(`/boop/${id}`),
  report: (input: { postId?: string; personId?: string; reason: 'spam' | 'mean' | 'unsafe' | 'other'; note?: string }) => post('/reports', input),
  activity: () => get<Activity[]>('/activity'),
  activityRead: () => post('/activity/read'),

  chats: () => get<Chat[]>('/chats'),
  chat: (id: string) => get<Chat>(`/chats/${id}`),
  openChat: (people: string[], title = '') => post<Chat>('/chats', { people, title }),
  changeChat: (id: string, input: Partial<{ title: string; muted: boolean; add: string[] }>) => call<Chat>('PATCH', `/chats/${id}`, input),
  leaveChat: (id: string) => post(`/chats/${id}/leave`),
  messages: (id: string, before?: string) => get<{ messages: Message[]; more: boolean }>(`/chats/${id}/messages${before ? `?before=${before}` : ''}`),
  say: (id: string, input: { kind: MessageKind; body?: string; mediaId?: string; postId?: string; replyTo?: string | null }) => post<Message>(`/chats/${id}/messages`, input),
  read: (id: string) => post(`/chats/${id}/read`),
  react: (id: string, emoji: string) => post(`/messages/${id}/react`, { emoji }),
  unsay: (id: string) => call('DELETE', `/messages/${id}`),

  map: () => get<{ spots: Spot[]; posts: MapPost[] }>('/map'),
  spot: (input: { lat: number; lng: number; battery: number | null; charging: boolean }) => call<Spot>('PUT', '/spot', input),
  ghost: (ghost: GhostMode) => call<Me>('PATCH', '/me', { settings: { ghost } }),

  reports: () => get<Report[]>('/admin/reports'),
  closeReport: (id: string, action: 'remove' | 'keep') => post(`/admin/reports/${id}`, { action }),

  image: (file: Blob) => {
    const form = new FormData()
    form.set('file', file, 'photo')
    return call<Media>('POST', '/media', form)
  },
  audio: (file: Blob, duration: number, peaks: number[]) => {
    const form = new FormData()
    form.set('kind', 'audio')
    form.set('file', file, 'note')
    form.set('duration', String(duration))
    form.set('peaks', JSON.stringify(peaks.map((n) => +n.toFixed(3))))
    return call<Media>('POST', '/media', form)
  },
}

export const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof Refused && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
})
/** Names every cached thing once. */
export const keys = {
  me: ['me'] as const,
  calendar: (scope: Scope) => ['calendar', scope] as const,
  day: (day: Day, scope: Scope) => ['day', day, scope] as const,
  post: (id: string) => ['post', id] as const,
  comments: (id: string) => ['comments', id] as const,
  profile: (username: string) => ['profile', username] as const,
  friends: ['friends'] as const,
  asks: ['asks'] as const,
  activity: ['activity'] as const,
  chats: ['chats'] as const,
  messages: (id: string) => ['messages', id] as const,
  map: ['map'] as const,
}
/** The small copy of one of our own pictures. */
export const small = (url: string) => url.replace(/(?<!\.s)\.webp$/, '.s.webp')
