import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import postgres from 'postgres'

/** Postgres to make a throwaway database in, and a Redis. See “Working on it” in the README. */
const ADMIN = process.env.TEST_DATABASE_URL ?? 'postgres://twentytwentyseven:dev@127.0.0.1:5432/twentytwentyseven'
const REDIS = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/9'

const freePort = () => new Promise<number>((resolve) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address() as { port: number }
    s.close(() => resolve(port))
  })
})

/** The real server, on a database of its own that is gone afterwards. */
export async function start() {
  const name = `test_2027_${process.pid}_${Date.now().toString(36)}`
  const admin = postgres(ADMIN, { max: 1, onnotice: () => {} })
  await admin`create database ${admin(name)}`
  const url = new URL(ADMIN)
  url.pathname = `/${name}`
  const data = await mkdtemp(path.join(tmpdir(), '2027-'))
  const port = await freePort()
  const base = `http://127.0.0.1:${port}`
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATABASE_URL: url.href, REDIS_URL: REDIS, DATA_DIR: data, INVITE_CODE: '', CAPSULE_TICK: '400' },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break
    if (i > 150 || child.exitCode !== null) throw new Error('The server did not start.')
    await new Promise((r) => setTimeout(r, 100))
  }
  const sql = postgres(url.href, { max: 2, onnotice: () => {} })
  return {
    base,
    sql,
    async stop() {
      const gone = new Promise((r) => child.once('exit', r))
      child.kill('SIGTERM')
      await gone
      await sql.end()
      await admin`drop database ${admin(name)} with (force)`
      await admin.end()
      await rm(data, { recursive: true, force: true })
    },
  }
}

export type Someone = Awaited<ReturnType<typeof join>>
let n = 0
/** Somebody new, who talks to the API the way their browser would. */
export async function join(base: string, username: string) {
  // Everybody knocks from an address of their own, or the door would think it was one person.
  const from = { 'x-forwarded-for': `10.9.${Math.floor(++n / 250)}.${n % 250}` }
  let cookie = ''
  const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
    const form = body instanceof FormData
    const r = await fetch(`${base}/api${url}`, { method, headers: { ...from, cookie, ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }, body: form ? body : body === undefined ? undefined : JSON.stringify(body) })
    const set = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    if (set) cookie = set
    return { status: r.status, body: (await r.json().catch(() => null)) as any, text: () => r.text() }
  }
  const made = await call('POST', '/auth/join', { name: username, username, password: 'password1', face: { color: 'cobalt', shape: 'circle', eyes: 'dots', mouth: 'smile', hat: 'none' } })
  if (made.status >= 300) throw new Error(`${username} could not join: ${JSON.stringify(made.body)}`)
  return { id: made.body.id as string, username, call, get: (u: string) => call('GET', u), post: (u: string, b?: unknown) => call('POST', u, b), patch: (u: string, b?: unknown) => call('PATCH', u, b), put: (u: string, b?: unknown) => call('PUT', u, b), del: (u: string, b?: unknown) => call('DELETE', u, b), cookie: () => cookie }
}
export const befriend = async (a: Someone, b: Someone) => {
  await a.post(`/friends/${b.id}`)
  await b.post(`/friends/${a.id}`)
}
