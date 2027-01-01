import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import postgres from 'postgres'
import { DATABASE_URL } from './env'

export const sql = postgres(DATABASE_URL, {
  max: 12,
  onnotice: () => {},
  // A `date` is a label here, never an instant: keep it as the text it is.
  types: { date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } },
})
export type Sql = typeof sql

const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'
/** A short id that sorts by time: 9 characters of clock, then 80 random bits. */
export function newId(at = Date.now()) {
  let time = ''
  for (let n = at, i = 0; i < 9; i++, n = Math.floor(n / 32)) time = ALPHABET[n % 32] + time
  let tail = ''
  for (const byte of randomBytes(16)) tail += ALPHABET[byte & 31]
  return time + tail
}

const DIR = path.resolve(process.env.MIGRATIONS_DIR ?? './server/migrations')

export async function migrate() {
  // Two copies of the app may start at once; the lock lets one of them do this.
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(2027)`
    await tx`create table if not exists migrations (name text primary key, at timestamptz not null default now())`
    const done = new Set((await tx<{ name: string }[]>`select name from migrations`).map((r) => r.name))
    for (const name of (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue
      await tx.unsafe(await readFile(path.join(DIR, name), 'utf8'))
      await tx`insert into migrations (name) values (${name})`
      console.log(`migrated ${name}`)
    }
  })
}
