import type { Activity, Message } from '@shared/types'
import { toast } from '@/components/liquid-glass/glass-toast'
import { Refused } from '@/lib/api'
import { sound } from '@/lib/sound'

/** What a toast of ours carries: whose face to show, and where a press goes. */
export type Note = { face?: Activity['person']; to?: string }

export const activityLine = (a: Activity) => {
  switch (a.kind) {
    case 'sticker': return 'stuck something on your post'
    case 'comment': return a.detail
    case 'friend_ask': return 'wants to be friends'
    case 'friend_yes': return 'is your friend now'
    case 'boop': return 'booped you'
    case 'capsule': return a.person ? 'has a capsule that just opened' : 'Your capsule just opened'
    case 'vote': return `picked “${a.detail}”`
  }
}
export const activityLink = (a: Activity) => (a.postId ? `/p/${a.postId}` : a.person ? `/u/${a.person.username}` : '/')
const MESSAGE: Partial<Record<Message['kind'], string>> = { photo: 'sent a photo', voice: 'sent a voice note', post: 'shared a post', boop: 'booped you' }

const show = (title: string, description: string | undefined, data: Note, id?: string) => toast({ id, title, description, data, duration: 4500 })
export const announce = {
  message: (m: Message) => (sound.get(), show(m.author.name, m.body || MESSAGE[m.kind], { face: m.author, to: `/chats/${m.chatId}` }, `chat-${m.chatId}`)),
  activity: (a: Activity) => (sound.get(), show(a.person?.name ?? '2027', activityLine(a), { face: a.person, to: activityLink(a) })),
  done: (title: string, description?: string) => show(title, description, {}),
  oops: (error: unknown) => show(error instanceof Refused ? error.message : 'Something broke. Try that again.', undefined, {}, 'oops'),
}
