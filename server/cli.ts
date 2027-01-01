import { hashPassword } from './auth'
import { redis } from './bus'
import { migrate, sql } from './db'
import { seed } from './demo/seed'

const HELP = `Usage:
  seed                          fill an empty 2027 with demo people (sign in as demo / demo2027)
  admin <username>              let someone review reports and remove posts
  reset <username> <password>   give someone who is locked out a new password`

const [command, username = '', password = ''] = process.argv.slice(2)
const name = username.toLowerCase().replace(/^@/, '')
await migrate()
if (command === 'seed') await seed()
else if (command === 'admin' && name) {
  const rows = await sql`update users set role = 'admin' where username = ${name} returning 1`
  console.log(rows.length ? `${name} is an admin now.` : `Nobody here is called ${name}.`)
} else if (command === 'reset' && name && password.length >= 8) {
  const rows = await sql`update users set password = ${await hashPassword(password)} where username = ${name} returning id`
  if (rows.length) await sql`delete from sessions where user_id = ${rows[0].id}`
  console.log(rows.length ? `${name} has a new password, and is signed out everywhere.` : `Nobody here is called ${name}.`)
} else console.log(HELP)
await Promise.all([sql.end(), redis.quit()])
process.exit(0)
