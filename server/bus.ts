import { Redis } from 'ioredis'
import type { ServerEvent } from '../shared/types'
import { REDIS_URL } from './env'

export const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 2 })
const listener = new Redis(REDIS_URL, { maxRetriesPerRequest: null })
for (const client of [redis, listener]) client.on('error', (error) => console.error('valkey:', error.message))

type Parcel = { to: string[] | 'all'; event: ServerEvent }
type Deliver = (to: string[] | 'all', event: ServerEvent) => void

/** Hands an event to everyone it is for, whichever copy of the app holds their socket. */
export const send = (to: string[] | 'all', event: ServerEvent) => {
  if (to !== 'all' && to.length === 0) return
  void redis.publish('bus', JSON.stringify({ to, event } satisfies Parcel)).catch(() => {})
}

export async function listen(deliver: Deliver) {
  listener.on('message', (_channel, text) => {
    const { to, event } = JSON.parse(text) as Parcel
    deliver(to, event)
  })
  await listener.subscribe('bus')
}

/** True while `key` has been used fewer than `max` times in the last `seconds`. */
export async function allow(key: string, max: number, seconds: number) {
  const name = `limit:${key}`
  const count = await redis.incr(name)
  if (count === 1) await redis.expire(name, seconds)
  return count <= max
}

// Who is around. Each open socket is one member, scored by when it lapses, so a copy of the app
// that dies without saying goodbye only leaves people "online" for a minute.
const LAPSE = 60_000
export const arrive = async (userId: string, socket: string) => {
  await redis.zadd(`on:${userId}`, Date.now() + LAPSE, socket)
  await redis.pexpire(`on:${userId}`, LAPSE)
}
export const leave = async (userId: string, socket: string) => {
  await redis.zrem(`on:${userId}`, socket)
  return !(await isOnline([userId])).has(userId)
}
export async function isOnline(ids: string[]) {
  const on = new Set<string>()
  if (!ids.length) return on
  const pipe = redis.pipeline()
  for (const id of ids) pipe.zcount(`on:${id}`, Date.now(), '+inf')
  const counts = (await pipe.exec()) ?? []
  counts.forEach(([, n], i) => Number(n) > 0 && on.add(ids[i]))
  return on
}
