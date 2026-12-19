// ─── Prévia do globo a partir da textura equiretangular ──────────────────────
// Uso:  node scripts/preview-atlas.mjs ["docs/atlas/Mapa Segunda Versão.png"]
// Sem argumento, usa o "Mapa*.png" mais recente de docs/atlas (pela data de
// modificação). Gera preview-globo.png ao lado da textura, com 4 vistas
// (0°, 90°, 180° e 270°). Não é usado pelo site: é só uma ferramenta de revisão.

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

function findInput() {
  if (process.argv[2]) return process.argv[2]
  const dir = 'docs/atlas'
  const files = fs.readdirSync(dir)
    .filter(f => f.startsWith('Mapa') && f.endsWith('.png'))
    .map(f => ({ f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
  if (!files.length) throw new Error('Textura não encontrada em docs/atlas.')
  return path.join(dir, files[0].f)
}

const input = findInput()
console.log(`Lendo ${input}...`)

const { data, info } = await sharp(input)
  .toColourspace('srgb')
  .raw()
  .toBuffer({ resolveWithObject: true })
const W = info.width
const H = info.height
const C = info.channels

const texel = (u, v) => {
  const x = Math.min(W - 1, Math.max(0, Math.floor(u * W)))
  const y = Math.min(H - 1, Math.max(0, Math.floor(v * H)))
  const i = (y * W + x) * C
  return [data[i], data[i + 1], data[i + 2]]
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

// ─── Saída ──────────────────────────────────────────────────────────────────
const outFile = path.join(path.dirname(input), 'preview-globo.png')
await sharp(out, { raw: { width: OUT, height: OUT, channels: 3 } })
  .png({ compressionLevel: 9 })
  .toFile(outFile)
console.log(`OK: ${outFile}`)
