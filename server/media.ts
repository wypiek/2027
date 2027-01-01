import { createReadStream } from 'node:fs'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { Hono } from 'hono'
import sharp from 'sharp'
import { allow } from './bus'
import { type Env, fail, requireUser } from './auth'
import { newId, sql } from './db'
import { DATA_DIR, MAX_AUDIO, MAX_IMAGE } from './env'
import { type MediaRow, mediaView } from './views'

// Two letters of the random tail, so no folder grows too large. (The head of an id is its clock.)
const dirOf = (id: string) => path.join(DATA_DIR, 'media', id.slice(-2))
const fileOf = (id: string, ext: string) => path.join(dirOf(id), `${id}.${ext}`)

/** What a recording really is, by its first bytes: never by what its name or type claims. */
function audioKind(b: Buffer) {
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return 'webm'
  if (b.toString('latin1', 0, 4) === 'OggS') return 'ogg'
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'm4a'
  if (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'mp3'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') return 'wav'
  return null
}

/** Re-encodes a picture. That also drops everything a phone writes into one, its GPS position included. */
export async function saveImage(ownerId: string, input: Buffer) {
  const meta = await sharp(input).metadata()
  const animated = (meta.pages ?? 1) > 1 && (meta.pages ?? 1) <= 200
  const id = newId()
  await mkdir(dirOf(id), { recursive: true })
  const big = await sharp(input, { animated }).rotate().resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(fileOf(id, 'webp'))
  await sharp(input).rotate().resize(720, 720, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toFile(fileOf(id, 's.webp'))
  const [r, g, b] = await sharp(input).resize(1, 1).flatten({ background: '#fff' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const [row] = await sql<MediaRow[]>`
    insert into media (id, owner_id, kind, ext, width, height, color)
    values (${id}, ${ownerId}, 'image', 'webp', ${big.width}, ${big.pageHeight ?? big.height}, ${`rgb(${r} ${g} ${b})`}) returning *`
  return mediaView(row)
}

export async function saveAudio(ownerId: string, input: Buffer, duration: number, peaks: number[]) {
  const ext = audioKind(input)
  if (!ext) return fail(415, 'That is not a recording we can play.')
  const id = newId()
  await mkdir(dirOf(id), { recursive: true })
  await writeFile(fileOf(id, ext), input)
  const [row] = await sql<MediaRow[]>`
    insert into media (id, owner_id, kind, ext, duration, peaks) values (${id}, ${ownerId}, 'audio', ${ext}, ${duration}, ${sql.json(peaks)}) returning *`
  return mediaView(row)
}

/** Forgets media nothing points at any more. */
export async function dropMedia(ids: string[]) {
  if (!ids.length) return
  const rows = await sql<{ id: string; ext: string }[]>`
    delete from media m where m.id = any(${ids})
      and not exists (select 1 from posts p where m.id = any(p.media_ids)) and not exists (select 1 from messages x where x.media_id = m.id and not x.removed)
      and not exists (select 1 from users u where u.photo_id = m.id)
    returning id, ext`
  await dropFiles(rows)
}
export const dropFiles = (rows: { id: string; ext: string }[]) =>
  Promise.all(rows.flatMap(({ id, ext }) => [fileOf(id, ext), fileOf(id, 's.webp')].map((file) => rm(file, { force: true }))))

export const uploads = new Hono<Env>().post('/', requireUser, async (c) => {
  const me = c.get('me')
  if (!(await allow(`upload:${me}`, 120, 3600))) fail(429, 'That is a lot of uploads. Try again in a bit.')
  if (Number(c.req.header('content-length') ?? 0) > MAX_IMAGE + 64_000) fail(413, 'That file is too big. 20 MB is the most.')
  const form = await c.req.formData().catch(() => fail(400, 'That upload did not arrive whole.'))
  const file = form.get('file')
  if (!(file instanceof File)) return fail(400, 'No file came with that.')
  const input = Buffer.from(await file.arrayBuffer())
  if (form.get('kind') === 'audio') {
    if (input.length > MAX_AUDIO) fail(413, 'That recording is too long.')
    const duration = Math.min(600, Math.max(0, Number(form.get('duration')) || 0))
    let peaks: number[] = []
    try {
      peaks = (JSON.parse(String(form.get('peaks') ?? '[]')) as unknown[]).slice(0, 48).map((n) => Math.min(1, Math.max(0, Number(n) || 0)))
    } catch {}
    return c.json(await saveAudio(me, input, duration, peaks))
  }
  if (input.length > MAX_IMAGE) fail(413, 'That picture is too big. 20 MB is the most.')
  return c.json(await saveImage(me, input).catch(() => fail(415, 'We could not read that picture.')))
})

const TYPES: Record<string, string> = { webp: 'image/webp', 's.webp': 'image/webp', webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav' }

/** Serves a file by its name: 80 random bits that are only ever handed to people who may see it. */
export const files = new Hono().get('/:name', async (c) => {
  const [, id, ext] = c.req.param('name').match(/^([0-9a-z]{25})\.(s\.webp|webp|webm|ogg|m4a|mp3|wav)$/) ?? []
  if (!id) return c.notFound()
  const file = fileOf(id, ext)
  const info = await stat(file).catch(() => null)
  if (!info) return c.notFound()
  const headers: Record<string, string> = { 'content-type': TYPES[ext], 'cache-control': 'private, max-age=31536000, immutable', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' }
  const stream = (start: number, end: number) => Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream
  // Safari will not play audio from a server that does not answer ranges.
  const range = c.req.header('range')?.match(/^bytes=(\d*)-(\d*)$/)
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1
    if (start > end) return c.body(null, 416, { 'content-range': `bytes */${info.size}` })
    return c.body(stream(start, end), 206, { ...headers, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${info.size}` })
  }
  return c.body(stream(0, info.size - 1), 200, { ...headers, 'content-length': String(info.size) })
})
