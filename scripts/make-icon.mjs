// Génère toutes les icônes (appli de bureau + PWA) : un « B » blanc sur fond indigo.
//   node scripts/make-icon.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const inRect = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
const ring = (x, y, cx, cy, ro, ri) => { const d = (x - cx) ** 2 + (y - cy) ** 2; return d <= ro * ro && d >= ri * ri }
// Lettre B dessinée dans un repère de 512 x 512
const isB = (x0, y) => {
  const x = x0 + 20
  return inRect(x, y, 170, 120, 232, 392) || inRect(x, y, 170, 120, 290, 182) || inRect(x, y, 170, 225, 290, 287) ||
    inRect(x, y, 170, 330, 300, 392) || (x >= 290 && ring(x, y, 290, 203.5, 83.5, 21.5)) || (x >= 300 && ring(x, y, 300, 308.5, 83.5, 21.5))
}

// Rend une icône de `size` pixels ; `round` = fond en disque, sinon carré plein (maskable / iOS).
function render(size, round) {
  const SS = 3 // sur-échantillonnage pour des bords lisses
  const px = Buffer.alloc(size * size * 4)
  const k = 512 / size / SS
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const fx = (x * SS + sx + 0.5) * k, fy = (y * SS + sy + 0.5) * k
      if (round && !inCircle(fx, fy, 256, 256, 250)) continue
      const white = isB(fx, fy)
      r += white ? 255 : 79; g += white ? 255 : 70; b += white ? 255 : 229; a += 255
    }
    const n = SS * SS, i = (y * size + x) * 4
    if (a > 0) { px[i] = Math.round(r / (a / 255)); px[i + 1] = Math.round(g / (a / 255)); px[i + 2] = Math.round(b / (a / 255)); px[i + 3] = Math.round(a / n) }
  }
  return png(size, px)
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}
function png(S, px) {
  const raw = Buffer.alloc((S * 4 + 1) * S)
  for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; px.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

mkdirSync('build', { recursive: true })
const out = {
  'build/icon.png': render(512, true),            // appli de bureau
  'public/icon-192.png': render(192, true),       // PWA
  'public/icon-512.png': render(512, true),
  'public/icon-maskable-512.png': render(512, false), // Android : le système arrondit lui-même
  'public/apple-touch-icon.png': render(180, false),  // iPhone : écran d'accueil
}
for (const [f, buf] of Object.entries(out)) { writeFileSync(f, buf); console.log(f, buf.length, 'octets') }
