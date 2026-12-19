import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const S = 512
const px = Buffer.alloc(S * S * 4)
const inRect = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
// lettre B : barre verticale + 3 barres horizontales + 2 arcs
const ring = (x, y, cx, cy, ro, ri) => { const d = (x - cx) ** 2 + (y - cy) ** 2; return d <= ro * ro && d >= ri * ri }
const isB = (x0, y) => {
  const x = x0 + 20 // recentre la lettre
  return inRect(x, y, 170, 120, 232, 392) || inRect(x, y, 170, 120, 290, 182) || inRect(x, y, 170, 225, 290, 287) ||
    inRect(x, y, 170, 330, 300, 392) || (x >= 290 && ring(x, y, 290, 203.5, 83.5, 21.5)) || (x >= 300 && ring(x, y, 300, 308.5, 83.5, 21.5))
}
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const i = (y * S + x) * 4
  if (inCircle(x, y, 256, 256, 250)) {
    const white = isB(x, y)
    px[i] = white ? 255 : 79; px[i + 1] = white ? 255 : 70; px[i + 2] = white ? 255 : 229; px[i + 3] = 255
  }
}
// encodage PNG minimal
const raw = Buffer.alloc((S * 4 + 1) * S)
for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; px.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4) }
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6
mkdirSync('build', { recursive: true })
writeFileSync('build/icon.png', Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
]))
console.log('build/icon.png créé')
