// ─── Prévia do globo a partir da textura equiretangular ──────────────────────
// Uso:  node scripts/preview-atlas.mjs "docs/atlas/Mapa Primeira Versão.png"
// Gera docs/atlas/preview-globo.png com 4 vistas (0°, 90°, 180° e 270°).
// Suporta PNG indexado de 8 bits sem interlacing (formato exportado pelo
// Photoshop no mapa V1). Não é usado pelo site: é só uma ferramenta de revisão.

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const input = process.argv[2]
if (!input) {
  console.error('Uso: node scripts/preview-atlas.mjs <textura.png>')
  process.exit(1)
}

const buf = fs.readFileSync(input)
if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Não é um PNG.')

let off = 8
let ihdr, plte, trns
const idat = []
while (off < buf.length) {
  const len = buf.readUInt32BE(off)
  const type = buf.toString('ascii', off + 4, off + 8)
  const data = buf.subarray(off + 8, off + 8 + len)
  if (type === 'IHDR') ihdr = data
  else if (type === 'PLTE') plte = data
  else if (type === 'tRNS') trns = data
  else if (type === 'IDAT') idat.push(data)
  else if (type === 'IEND') break
  off += 12 + len
}
if (!ihdr || !plte) throw new Error('PNG sem IHDR/PLTE (esperado: indexado).')
const W = ihdr.readUInt32BE(0)
const H = ihdr.readUInt32BE(4)
const depth = ihdr[8]
const colorType = ihdr[9]
const interlace = ihdr[12]
if (depth !== 8 || colorType !== 3 || interlace !== 0) {
  throw new Error(`Formato não suportado: depth=${depth} colorType=${colorType} interlace=${interlace}`)
}

const raw = zlib.inflateSync(Buffer.concat(idat))
const stride = W
const pixels = Buffer.alloc(W * H)
let pos = 0
let prev = Buffer.alloc(stride)
for (let y = 0; y < H; y++) {
  const filter = raw[pos++]
  const row = raw.subarray(pos, pos + stride)
  pos += stride
  const out = Buffer.alloc(stride)
  for (let x = 0; x < stride; x++) {
    const a = x >= 1 ? out[x - 1] : 0
    const b = prev[x]
    const c = x >= 1 ? prev[x - 1] : 0
    let v = row[x]
    if (filter === 1) v = (v + a) & 255
    else if (filter === 2) v = (v + b) & 255
    else if (filter === 3) v = (v + ((a + b) >> 1)) & 255
    else if (filter === 4) {
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255
    }
    out[x] = v
  }
  out.copy(pixels, y * stride)
  prev = out
}

const pal = (i) => [plte[i * 3], plte[i * 3 + 1], plte[i * 3 + 2]]
const texel = (u, v) => {
  const x = Math.min(W - 1, Math.max(0, Math.floor(u * W)))
  const y = Math.min(H - 1, Math.max(0, Math.floor(v * H)))
  return pal(pixels[y * W + x])
}

// ─── Render ─────────────────────────────────────────────────────────────────
const Q = 600
const OUT = Q * 2
const R = Q * 0.44
const bg = [10, 20, 28]
const out = Buffer.alloc(OUT * OUT * 3)
for (let y = 0; y < OUT; y++) {
  for (let x = 0; x < OUT; x++) {
    out[(y * OUT + x) * 3] = bg[0]
    out[(y * OUT + x) * 3 + 1] = bg[1]
    out[(y * OUT + x) * 3 + 2] = bg[2]
  }
}
// estrelas determinísticas
let seed = 1234567
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000)
for (let i = 0; i < 650; i++) {
  const x = Math.floor(rnd() * OUT)
  const y = Math.floor(rnd() * OUT)
  const b = 60 + Math.floor(rnd() * 120)
  out[(y * OUT + x) * 3] = b
  out[(y * OUT + x) * 3 + 1] = b
  out[(y * OUT + x) * 3 + 2] = Math.min(255, b + 20)
}

const views = [
  { lon: 0, lat: 15, ox: 0, oy: 0 },
  { lon: 90, lat: 15, ox: Q, oy: 0 },
  { lon: 180, lat: 15, ox: 0, oy: Q },
  { lon: 270, lat: 15, ox: Q, oy: Q },
]

const light = [-0.45, 0.55, 0.7]
const llen = Math.hypot(...light)
for (let i = 0; i < 3; i++) light[i] /= llen

for (const view of views) {
  const cx = view.ox + Q / 2
  const cy = view.oy + Q / 2
  const lat0 = (view.lat * Math.PI) / 180
  const cosLat = Math.cos(lat0)
  const sinLat = Math.sin(lat0)
  for (let py = 0; py < Q; py++) {
    for (let px = 0; px < Q; px++) {
      const nx = (px - Q / 2) / R
      const ny = -(py - Q / 2) / R
      const r2 = nx * nx + ny * ny
      const ox = view.ox + px
      const oy = view.oy + py
      const idx = (oy * OUT + ox) * 3
      if (r2 > 1) {
        // halo atmosférico
        if (r2 < 1.045) {
          const k = Math.max(0, 1 - (Math.sqrt(r2) - 1) / 0.045)
          out[idx] = Math.min(255, out[idx] + 40 * k)
          out[idx + 1] = Math.min(255, out[idx + 1] + 80 * k)
          out[idx + 2] = Math.min(255, out[idx + 2] + 100 * k)
        }
        continue
      }
      const nz = Math.sqrt(1 - r2)
      // inclina a esfera para o centro da vista
      const vy = ny * cosLat - nz * sinLat
      const vz = ny * sinLat + nz * cosLat
      const lat = Math.asin(Math.max(-1, Math.min(1, vy))) * 180 / Math.PI
      let lon = view.lon + Math.atan2(nx, vz) * 180 / Math.PI
      while (lon < -180) lon += 360
      while (lon >= 180) lon -= 360
      const u = (lon + 180) / 360
      const v = (90 - lat) / 180
      let [r, g, b] = texel(u, v)
      // iluminação
      const diff = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2])
      const shade = 0.55 + 0.6 * diff
      r = Math.min(255, Math.round(r * shade + 8))
      g = Math.min(255, Math.round(g * shade + 8))
      b = Math.min(255, Math.round(b * shade + 10))
      // leve escurecimento nas bordas
      const edge = Math.min(1, (1 - Math.sqrt(r2)) * 9)
      r = Math.round(r * (0.82 + 0.18 * edge))
      g = Math.round(g * (0.82 + 0.18 * edge))
      b = Math.round(b * (0.82 + 0.18 * edge))
      out[idx] = r
      out[idx + 1] = g
      out[idx + 2] = b
    }
  }
}

// divisórias entre as 4 vistas
for (let i = 0; i < OUT; i++) {
  out[(Q * OUT + i) * 3] = 40
  out[(Q * OUT + i) * 3 + 1] = 60
  out[(Q * OUT + i) * 3 + 2] = 70
  out[(i * OUT + Q) * 3] = 40
  out[(i * OUT + Q) * 3 + 1] = 60
  out[(i * OUT + Q) * 3 + 2] = 70
}

// ─── Encoder PNG (RGB) ──────────────────────────────────────────────────────
const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c >>> 0
}
function crc32(data) {
  let c = 0xffffffff
  for (const byte of data) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
const rawRows = Buffer.alloc(OUT * (OUT * 3 + 1))
for (let y = 0; y < OUT; y++) {
  rawRows[y * (OUT * 3 + 1)] = 0
  out.copy(rawRows, y * (OUT * 3 + 1) + 1, y * OUT * 3, (y + 1) * OUT * 3)
}
const ihdrOut = Buffer.alloc(13)
ihdrOut.writeUInt32BE(OUT, 0)
ihdrOut.writeUInt32BE(OUT, 4)
ihdrOut[8] = 8
ihdrOut[9] = 2
const png = Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'),
  chunk('IHDR', ihdrOut),
  chunk('IDAT', zlib.deflateSync(rawRows, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
])
const outFile = path.join(path.dirname(input), 'preview-globo.png')
fs.writeFileSync(outFile, png)
console.log(`OK: ${outFile}`)
