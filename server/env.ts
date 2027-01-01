import path from 'node:path'

const env = process.env
export const PROD = env.NODE_ENV === 'production'
export const PORT = Number(env.PORT ?? 2027)
export const HOST = env.HOST ?? '0.0.0.0'
export const DATABASE_URL = env.DATABASE_URL ?? 'postgres://twentytwentyseven:dev@127.0.0.1:5432/twentytwentyseven'
export const REDIS_URL = env.REDIS_URL ?? 'redis://127.0.0.1:6379'
export const DATA_DIR = path.resolve(env.DATA_DIR ?? './data')
export const WEB_DIR = path.resolve(env.WEB_DIR ?? './dist/web')
/** Anyone may join unless this is set; then a new account needs the code. */
export const INVITE_CODE = env.INVITE_CODE?.trim() || null
export const PUSH_CONTACT = env.PUSH_CONTACT?.trim() || 'https://github.com/wypiek/2027'
export const MAX_IMAGE = 20 * 1024 * 1024
export const MAX_AUDIO = 12 * 1024 * 1024
/** How often sealed capsules are looked at, in ms. */
export const CAPSULE_TICK = Number(env.CAPSULE_TICK ?? 15_000)
