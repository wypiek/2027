// Draws the PNG icons from web/public/icon.svg. Run it again after changing the drawing: node scripts/icons.mjs
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const out = new URL('../web/public/', import.meta.url).pathname
const icon = await readFile(`${out}icon.svg`, 'utf8')
const square = icon.replace('rx="118"', 'rx="0"')
const small = (by) => square.replace('<rect x="66"', `<g transform="translate(256 256) scale(${by}) translate(-256 -256)"><rect x="66"`).replace('</svg>', '</g></svg>')
const png = (svg, size, name) => sharp(Buffer.from(svg), { density: 300 }).resize(size).png({ compressionLevel: 9 }).toFile(out + name)
await png(icon, 192, 'icon-192.png')
await png(icon, 512, 'icon-512.png')
await png(square, 180, 'icon-180.png')
// Android cuts its own shape out of this one, and keeps only the middle.
await png(small(0.78), 512, 'icon-mask.png')
// The status bar draws only what is not transparent.
await png('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path fill="#fff" fill-rule="evenodd" d="M36 11h24a37 37 0 0 1 0 74H36a37 37 0 0 1 0-74Zm-2 17a8 8 0 0 0-8 8v24a8 8 0 0 0 16 0V36a8 8 0 0 0-8-8Zm28 0a8 8 0 0 0-8 8v24a8 8 0 0 0 16 0V36a8 8 0 0 0-8-8Z"/></svg>', 96, 'badge.png')
