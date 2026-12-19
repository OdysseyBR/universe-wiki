// ─── Prepara a textura do Atlas para o MapLibre ─────────────────────────────
// Uso:  node scripts/prepare-atlas-texture.mjs [entrada.png]
//
// Sem argumento, usa o "Mapa*.png" mais recente de docs/atlas (pela data de
// modificação). A arte é uma imagem equiretangular 2:1 (lat/lon direto). O MapLibre
// projeta as fontes de imagem em Mercator, então esticamos/encolhemos cada
// linha para que os pinos (lat/lon) caiam exatamente sobre o relevo.
//
// Saída:
//   public/atlas/valenmor.webp          → 4096×2048 (Mercator, uso no globo)
//   public/atlas/valenmor-preview.webp  → 1024×512 (fallback/carregamento)

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const OUT_DIR = 'public/atlas'
const OUT_W = 4096
const OUT_H = 2048
const PREVIEW_W = 1024
const PREVIEW_H = 512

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
if (W !== 2 * H) throw new Error(`Textura precisa ser 2:1 (recebido ${W}×${H}).`)
if (C < 3) throw new Error(`Canais inesperados: ${C}`)

console.log(`Origem ${W}×${H} (${C} canais). Gerando Mercator ${OUT_W}×${OUT_H}...`)

const out = Buffer.alloc(OUT_W * OUT_H * 3)
const xScale = W / OUT_W
const vAt = (y) => {
  // y em pixels da saída → latitude Mercator → v equiretangular (0..1)
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / OUT_H))) * 180 / Math.PI
  return (90 - lat) / 180
}

// Amostra média de uma pequena vizinhança para suavizar as bordas do mapa.
function sample(sx, sy, acc) {
  const x0 = Math.max(0, Math.min(W - 1, Math.floor(sx)))
  const x1 = Math.max(0, Math.min(W - 1, x0 + 1))
  const y0 = Math.max(0, Math.min(H - 1, Math.floor(sy)))
  const y1 = Math.max(0, Math.min(H - 1, y0 + 1))
  const fx = Math.min(1, Math.max(0, sx - x0))
  const fy = Math.min(1, Math.max(0, sy - y0))
  const w00 = (1 - fx) * (1 - fy)
  const w10 = fx * (1 - fy)
  const w01 = (1 - fx) * fy
  const w11 = fx * fy
  for (let ch = 0; ch < 3; ch++) {
    const p00 = data[(y0 * W + x0) * C + ch]
    const p10 = data[(y0 * W + x1) * C + ch]
    const p01 = data[(y1 * W + x0) * C + ch]
    const p11 = data[(y1 * W + x1) * C + ch]
    acc[ch] += p00 * w00 + p10 * w10 + p01 * w01 + p11 * w11
  }
}

for (let y = 0; y < OUT_H; y++) {
  const v0 = vAt(y)
  const v1 = vAt(y + 1)
  const sy0 = v0 * H
  const sy1 = v1 * H
  for (let x = 0; x < OUT_W; x++) {
    const acc = [0, 0, 0]
    let n = 0
    // 2 amostras horizontais × 3 verticais (a fonte tem o dobro da largura).
    for (let ix = 0; ix < 2; ix++) {
      const sx = (x + (ix + 0.5) / 2) * xScale
      for (let iy = 0; iy < 3; iy++) {
        const sy = sy0 + ((iy + 0.5) / 3) * (sy1 - sy0)
        sample(sx, sy, acc)
        n++
      }
    }
    const o = (y * OUT_W + x) * 3
    out[o] = Math.round(acc[0] / n)
    out[o + 1] = Math.round(acc[1] / n)
    out[o + 2] = Math.round(acc[2] / n)
  }
  if (y % 512 === 0) process.stdout.write(`  ${Math.round((y / OUT_H) * 100)}%\r`)
}
process.stdout.write('  100%\n')

fs.mkdirSync(OUT_DIR, { recursive: true })

const base = sharp(out, { raw: { width: OUT_W, height: OUT_H, channels: 3 } })
await base.clone().webp({ quality: 86, effort: 6 }).toFile(path.join(OUT_DIR, 'valenmor.webp'))
await base.clone()
  .resize(PREVIEW_W, PREVIEW_H, { fit: 'fill' })
  .webp({ quality: 80, effort: 6 })
  .toFile(path.join(OUT_DIR, 'valenmor-preview.webp'))

for (const file of ['valenmor.webp', 'valenmor-preview.webp']) {
  const p = path.join(OUT_DIR, file)
  const kb = (fs.statSync(p).size / 1024).toFixed(0)
  console.log(`OK ${p} (${kb} KB)`)
}
