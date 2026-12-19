// ─── Prepara uma camada do Atlas para o MapLibre ────────────────────────────
// Uso:  node scripts/prepare-atlas-layer.mjs <entrada.png|webp> [slug]
//
// A arte da camada (ex.: relevo, fronteiras, rotas marítimas) é uma imagem
// equiretangular 2:1 com transparência, na mesma base da textura master
// (docs/atlas/Mapa*.png). O MapLibre projeta fontes de imagem em Mercator,
// então esta versão é pré-distorcida para Mercator preservando o canal alfa.
//
// Saída:
//   public/atlas/layers/<slug>.webp      → 4096×2048, Mercator, RGBA (WebP)
//   src/generated/atlasLayerFiles.json   → lista de camadas disponíveis no editor
//
// Sem slug, o nome vem do arquivo: "Rotas Marítimas.png" → "rotas-maritimas".

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { LAYER_IMAGE_PREFIX, normalizeLayerSlug } from '../shared/atlasLayers.js'

const OUT_DIR = 'public/atlas/layers'
const MANIFEST = 'src/generated/atlasLayerFiles.json'
const OUT_W = 4096
const OUT_H = 2048

function printUsage() {
  console.log(`Uso: node scripts/prepare-atlas-layer.mjs <entrada.png|webp> [slug]

A entrada precisa ser equiretangular 2:1 (ex.: 8192×4096) com transparência
(canal alfa) e as bordas esquerda/direita casando no meridiano ±180°.

Exemplos:
  node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Relevo.png"
  node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Rotas Mar.png" rotas-maritimas`)
}

const input = process.argv[2]
if (!input || input === '--help' || input === '-h') {
  printUsage()
  process.exit(input ? 0 : 1)
}
if (!fs.existsSync(input)) {
  console.error(`Arquivo não encontrado: ${input}`)
  process.exit(1)
}

const meta = await sharp(input).metadata()
if (!meta.width || !meta.height) throw new Error('Não foi possível ler as dimensões da imagem.')
if (meta.width !== meta.height * 2) {
  throw new Error(`A camada precisa ser equiretangular 2:1 (recebido ${meta.width}×${meta.height}).`)
}
if (!meta.hasAlpha) {
  throw new Error('A camada precisa ter transparência (canal alfa). Exporte como PNG/WebP com fundo transparente.')
}

const baseName = path.basename(input, path.extname(input))
const slug = normalizeLayerSlug(process.argv[3] || baseName)
if (!slug) throw new Error('Não foi possível gerar o slug da camada; informe um nome no segundo argumento.')
const outFile = path.join(OUT_DIR, `${slug}.webp`)

console.log(`Lendo ${input} (${meta.width}×${meta.height}, ${meta.channels} canais)...`)

// 1) Reduz a largura para 4096 mantendo as linhas equiretangulares originais.
const srcH = meta.height
const { data, info } = await sharp(input)
  .ensureAlpha()
  .resize({ width: OUT_W, height: srcH, fit: 'fill', kernel: 'lanczos3' })
  .raw()
  .toBuffer({ resolveWithObject: true })
if (info.channels !== 4) throw new Error(`Canais inesperados após o resize: ${info.channels}`)

// 2) Remapeia as linhas para Mercator. A amostragem vertical usa alfa
// pré-multiplicado para não criar halos escuros nas bordas transparentes.
console.log(`Gerando Mercator ${OUT_W}×${OUT_H} com transparência...`)
const out = Buffer.alloc(OUT_W * OUT_H * 4)
const vAt = (y) => {
  // y em pixels da saída → latitude Mercator → v equiretangular (0..1)
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / OUT_H))) * 180 / Math.PI
  return (90 - lat) / 180
}

for (let y = 0; y < OUT_H; y++) {
  const v0 = vAt(y)
  const v1 = vAt(y + 1)
  const samples = []
  for (let j = 0; j < 3; j++) {
    const sy = (v0 + ((j + 0.5) / 3) * (v1 - v0)) * srcH
    let y0 = Math.floor(sy)
    if (y0 < 0) y0 = 0
    if (y0 > srcH - 1) y0 = srcH - 1
    const y1 = y0 + 1 < srcH ? y0 + 1 : srcH - 1
    const fy = Math.max(0, Math.min(1, sy - y0))
    samples.push({ o0: y0 * OUT_W * 4, o1: y1 * OUT_W * 4, w0: 1 - fy, w1: fy })
  }

  const rowOut = y * OUT_W * 4
  for (let x = 0; x < OUT_W; x++) {
    const ox = x * 4
    let sr = 0
    let sg = 0
    let sb = 0
    let sa = 0
    for (let j = 0; j < 3; j++) {
      const s = samples[j]
      const i0 = s.o0 + ox
      const i1 = s.o1 + ox
      const wa0 = data[i0 + 3] * s.w0
      const wa1 = data[i1 + 3] * s.w1
      sa += wa0 + wa1
      sr += data[i0] * wa0 + data[i1] * wa1
      sg += data[i0 + 1] * wa0 + data[i1 + 1] * wa1
      sb += data[i0 + 2] * wa0 + data[i1 + 2] * wa1
    }
    const o = rowOut + ox
    const alpha = sa / 3
    if (alpha < 0.5) {
      out[o] = 0
      out[o + 1] = 0
      out[o + 2] = 0
      out[o + 3] = 0
      continue
    }
    const inv = 1 / sa
    out[o] = Math.min(255, Math.round(sr * inv))
    out[o + 1] = Math.min(255, Math.round(sg * inv))
    out[o + 2] = Math.min(255, Math.round(sb * inv))
    out[o + 3] = Math.round(alpha)
  }
  if (y % 256 === 0) process.stdout.write(`  ${Math.round((y / OUT_H) * 100)}%\r`)
}
process.stdout.write('  100%\n')

fs.mkdirSync(OUT_DIR, { recursive: true })
await sharp(out, { raw: { width: OUT_W, height: OUT_H, channels: 4 } })
  .webp({ quality: 84, effort: 6, alphaQuality: 90 })
  .toFile(outFile)

// 3) Atualiza o manifesto usado como sugestão no editor (/manage-atlas).
const files = fs.readdirSync(OUT_DIR)
  .filter(name => /\.(webp|png)$/i.test(name))
  .sort()
const manifest = files.map(name => `${LAYER_IMAGE_PREFIX}${name}`)
fs.mkdirSync(path.dirname(MANIFEST), { recursive: true })
fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)

const kb = (fs.statSync(outFile).size / 1024).toFixed(0)
console.log(`OK ${outFile} (${kb} KB)`)
console.log(`Use no editor (/manage-atlas, aba Camadas): ${LAYER_IMAGE_PREFIX}${slug}.webp`)
