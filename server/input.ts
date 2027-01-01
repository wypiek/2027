import type { Context } from 'hono'
import { z } from 'zod'
import { isDay } from '../shared/days'
import { EYES, HATS, MOUTHS, SHAPES } from '../shared/face'
import { TONES } from '../shared/days'
import { fail } from './auth'

export async function read<T extends z.ZodType>(c: Context, shape: T): Promise<z.output<T>> {
  const result = shape.safeParse(await c.req.json().catch(() => null))
  if (result.success) return result.data
  return fail(400, result.error.issues[0]?.message ?? 'That did not look right.')
}

const toneNames = TONES.map((t) => t.name) as [string, ...string[]]
export const tone = z.enum(toneNames)
export const day = z.string().refine(isDay, 'That is not a day.')
export const face = z.object({ color: tone, shape: z.enum(SHAPES), eyes: z.enum(EYES), mouth: z.enum(MOUTHS), hat: z.enum(HATS) })
export const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,20}$/, 'Usernames are 2 to 20 letters, numbers or underscores.')
export const password = z.string().min(8, 'Passwords need at least 8 characters.').max(200, 'That password is too long.')
export const name = z.string().trim().min(1, 'What should people call you?').max(40, 'That name is too long.')
/** Text as it was typed, without the runs of blank lines. */
export const words = (max: number, say = `Keep it under ${max} characters.`) => z.string().max(max, say).transform((s) => s.trim().replace(/\n{3,}/g, '\n\n'))
export const lat = z.number().min(-90).max(90)
export const lng = z.number().min(-180).max(180)
