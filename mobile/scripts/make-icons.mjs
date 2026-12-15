// ─── Gera os ícones do app (PNG) sem dependências externas ───────────────────
// Uso: node scripts/make-icons.mjs   (a partir da pasta mobile/)
// Cria: assets/icon.png, assets/adaptive-icon.png, assets/splash-icon.png
// Desenho: livro aberto branco com lombada dourada dentro de um anel dourado,
// sobre o azul-marinho da Vaha Wiki.

import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ASSETS = path.resolve(__dirname, '..', 'assets')
mkdirSync(ASSETS, { recursive: true })

// ─── PNG ─────────────────────────────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ─── Mini rasterizador (coordenadas normalizadas 0..1) ───────────────────────
function makeCanvas(size) {
  const buf = Buffer.alloc(size * size * 4)
  return { size, buf }
}

function blend(canvas, x, y, [r, g, b], a = 1) {
  if (x < 0 || y < 0 || x >= canvas.size || y >= canvas.size || a <= 0) return
  const i = (y * canvas.size + x) * 4
  const dstA = canvas.buf[i + 3] / 255
  const outA = a + dstA * (1 - a)
  if (outA <= 0) return
  const mix = (src, dst) => (src * a + dst * dstA * (1 - a)) / outA
  canvas.buf[i] = Math.round(mix(r, canvas.buf[i]))
  canvas.buf[i + 1] = Math.round(mix(g, canvas.buf[i + 1]))
  canvas.buf[i + 2] = Math.round(mix(b, canvas.buf[i + 2]))
  canvas.buf[i + 3] = Math.round(outA * 255)
}

// Cobertura com supersampling 2x2 para bordas suaves.
function fillShape(canvas, inside, color, alpha = 1) {
  const S = canvas.size
  const SS = 2
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let hits = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / S
          const v = (y + (sy + 0.5) / SS) / S
          if (inside(u, v)) hits++
        }
      }
      if (hits) blend(canvas, x, y, color, alpha * (hits / (SS * SS)))
    }
  }
}

// Polígono (coordenadas normalizadas)
function inPolygon(points, u, v) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

const NAVY_TOP = [26, 51, 71]
const NAVY_BOTTOM = [40, 75, 99]
const WHITE = [248, 250, 252]
const PAGE_SHADE = [222, 232, 240]
const GOLD = [224, 197, 60]
const GOLD_DARK = [186, 158, 34]
const TEAL = [60, 110, 113]

// Emblema: (u, v) em coordenadas normalizadas; `scale` encolhe em volta do centro.
function emblemInside(scale) {
  const cx = 0.5
  const cy = 0.5
  const map = (u, v) => [cx + (u - cx) / scale, cy + (v - cy) / scale]

  // Anel externo dourado
  const ring = (u, v) => {
    const [x, y] = map(u, v)
    const d = Math.hypot(x - 0.5, y - 0.5)
    return d <= 0.335 && d >= 0.285
  }
  const discTeal = (u, v) => {
    const [x, y] = map(u, v)
    return Math.hypot(x - 0.5, y - 0.5) < 0.285
  }

  // Livro aberto: duas páginas (levemente curvadas) + lombada
  const leftPage = [[0.27, 0.36], [0.48, 0.415], [0.48, 0.665], [0.27, 0.60]]
  const rightPage = [[0.73, 0.36], [0.52, 0.415], [0.52, 0.665], [0.73, 0.60]]
  const left = (u, v) => {
    const [x, y] = map(u, v)
    return inPolygon(leftPage, x, y)
  }
  const right = (u, v) => {
    const [x, y] = map(u, v)
    return inPolygon(rightPage, x, y)
  }
  const spine = (u, v) => {
    const [x, y] = map(u, v)
    return x >= 0.485 && x <= 0.515 && y >= 0.41 && y <= 0.675
  }
  // Linhas de "texto" nas páginas
  const lines = (u, v) => {
    const [x, y] = map(u, v)
    const rows = [0.47, 0.515, 0.56, 0.605]
    for (const ry of rows) {
      const onLeft = x >= 0.32 && x <= 0.44 && Math.abs(y - ry - 0.01) < 0.008
      const onRight = x >= 0.56 && x <= 0.68 && Math.abs(y - ry - 0.01) < 0.008
      if (onLeft || onRight) return true
    }
    return false
  }
  // Marcador (fita) dourado saindo da página direita
  const bookmark = (u, v) => {
    const [x, y] = map(u, v)
    return inPolygon([[0.62, 0.585], [0.665, 0.59], [0.665, 0.70], [0.6425, 0.675], [0.62, 0.70]], x, y)
  }

  return { ring, discTeal, left, right, spine, lines, bookmark }
}

function drawEmblem(canvas, scale, withBackground) {
  const S = canvas.size
  if (withBackground) {
    // Fundo em gradiente vertical + brilho suave
    for (let y = 0; y < S; y++) {
      const t = y / (S - 1)
      const base = NAVY_TOP.map((c, i) => c + (NAVY_BOTTOM[i] - c) * t)
      for (let x = 0; x < S; x++) {
        blend(canvas, x, y, base, 1)
      }
    }
    fillShape(canvas, (u, v) => Math.hypot(u - 0.5, v - 0.42) < 0.52, TEAL, 0.22)
  }
  const e = emblemInside(scale)
  fillShape(canvas, e.discTeal, NAVY_TOP, 0.55)
  fillShape(canvas, e.ring, GOLD, 1)
  fillShape(canvas, e.left, WHITE, 1)
  fillShape(canvas, e.right, PAGE_SHADE, 1)
  fillShape(canvas, e.lines, [150, 170, 185], 0.85)
  fillShape(canvas, e.spine, GOLD_DARK, 1)
  fillShape(canvas, e.bookmark, GOLD, 1)
}

function save(name, canvas) {
  const file = path.join(ASSETS, name)
  writeFileSync(file, encodePng(canvas.size, canvas.size, canvas.buf))
  console.log(`[icons] ${name} (${canvas.size}x${canvas.size})`)
}

// ícone do app: fundo cheio
{
  const c = makeCanvas(1024)
  drawEmblem(c, 1.0, true)
  save('icon.png', c)
}

// ícone adaptativo Android: fundo transparente, emblema dentro da zona segura
{
  const c = makeCanvas(1024)
  drawEmblem(c, 0.78, false)
  save('adaptive-icon.png', c)
}

// splash: transparente (o fundo azul vem do app.json)
{
  const c = makeCanvas(1024)
  drawEmblem(c, 0.95, false)
  save('splash-icon.png', c)
}

console.log('[icons] ok')
