import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { HTTPException } from 'hono/http-exception'
import { sql } from './db'

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>
const COOKIE = 'session'
const LIFE_DAYS = 90

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}:${(await derive(password, salt, 32)).toString('base64')}`
}
export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'base64'))
  return timingSafeEqual(hash, await derive(password, salt, 32))
}
/** Spent on a username nobody has, so a miss takes as long as a wrong password. */
export const DECOY = await hashPassword(randomBytes(12).toString('hex'))

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const isHttps = (c: Context) => c.req.header('x-forwarded-proto') === 'https' || new URL(c.req.url).protocol === 'https:'

export async function signIn(c: Context, userId: string) {
  const token = randomBytes(32).toString('base64url')
  await sql`insert into sessions (id, user_id, agent, expires_at)
    values (${digest(token)}, ${userId}, ${(c.req.header('user-agent') ?? '').slice(0, 300)}, now() + make_interval(days => ${LIFE_DAYS}))`
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: isHttps(c), path: '/', maxAge: LIFE_DAYS * 86400 })
}
export async function signOut(c: Context) {
  const token = getCookie(c, COOKIE)
  if (token) await sql`delete from sessions where id = ${digest(token)}`
  deleteCookie(c, COOKIE, { path: '/' })
}

export type Session = { sessionId: string; userId: string; role: 'member' | 'admin' }
export async function sessionFor(token: string | undefined): Promise<Session | null> {
  if (!token) return null
  const [row] = await sql<{ id: string; user_id: string; role: Session['role']; stale: boolean }[]>`
    select s.id, s.user_id, u.role, s.seen_at < now() - interval '10 minutes' as stale
    from sessions s join users u on u.id = s.user_id
    where s.id = ${digest(token)} and s.expires_at > now()`
  if (!row) return null
  if (row.stale) void sql`update sessions set seen_at = now(), expires_at = now() + make_interval(days => ${LIFE_DAYS}) where id = ${row.id}`.catch(() => {})
  return { sessionId: row.id, userId: row.user_id, role: row.role }
}
export const tokenFrom = (cookieHeader: string | undefined) => cookieHeader?.match(/(?:^|;\s*)session=([\w-]+)/)?.[1]

export type Env = { Variables: { session: Session; me: string } }
export const requireUser = createMiddleware<Env>(async (c, next) => {
  const session = await sessionFor(getCookie(c, COOKIE))
  if (!session) throw new HTTPException(401, { message: 'Sign in first.' })
  c.set('session', session)
  c.set('me', session.userId)
  await next()
})
/** Who is asking, when it is fine for that to be nobody. */
export const viewer = async (c: Context) => (await sessionFor(getCookie(c, COOKIE)))?.userId ?? null

export const ipOf = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local'
export const fail = (status: 400 | 403 | 404 | 409 | 413 | 415 | 429, message: string): never => {
  throw new HTTPException(status, { message })
}
