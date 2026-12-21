// ─── Prepara o relevo 3D do Atlas (heightmap contínuo + pirâmide DEM) ───────
// Uso:  node scripts/prepare-atlas-relief.mjs
//
// Lê a arte equiretangular 8192×4096 de docs/atlas/Filtros/Relevo.png, separa
// terra e oceano pelo canal alfa, converte as 10 faixas de cor em um heightmap
// CONTÍNUO (sem desfoque e sem ruído procedural) e grava uma pirâmide de tiles
// raster-dem Mercator em public/atlas/relief-dem/{z}/{x}/{y}.webp (zooms 0–4,
// 512 px, WebP sem perda, codificação Terrain-RGB do Mapbox).
//
// Para cada faixa, a elevação interpola entre os limiares vizinhos pela
// distância ao contorno inferior (faixas menores + oceano) e ao superior
// (faixas maiores). Componentes sem faixa acima viram cumes arredondados; na
// primeira faixa isso dá uma rampa suave da costa para o interior, sem colinas
// inventadas. As alturas nominais (0–1640 m) são multiplicadas por
// ATLAS_RELIEF_HEIGHT_SCALE na codificação, para o hillshade nativo render bem;
// o exagero do terreno é dividido pela mesma escala em shared/atlasRelief.js.

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {
  ATLAS_RELIEF_BAND_ELEVATIONS, ATLAS_RELIEF_BAND_THRESHOLDS,
  ATLAS_RELIEF_OCEAN_CUTOFF, ATLAS_RELIEF_BAND_MARGIN, ATLAS_RELIEF_HEIGHT_SCALE,
  ATLAS_RELIEF_DEM_TILE_SIZE, ATLAS_RELIEF_DEM_MIN_ZOOM, ATLAS_RELIEF_DEM_MAX_ZOOM,
  encodeTerrainRgb, reliefDemElevation,
} from '../shared/atlasRelief.js'

const INPUT = 'docs/atlas/Filtros/Relevo.png'
const OUT_DIR = 'public/atlas/relief-dem'
const OCEAN = 10
const TS = ATLAS_RELIEF_DEM_TILE_SIZE
const MAX_Z = ATLAS_RELIEF_DEM_MAX_ZOOM

// Cores dominantes da arte original (mesma ordem da rampa final).
const SOURCE_PALETTE = [
  [191, 255, 118], // #BFFF76
  [255, 241, 118], // #FFF176
  [255, 213, 79],  // #FFD54F
  [255, 179, 0],   // #FFB300
  [245, 124, 0],   // #F57C00
  [210, 105, 30],  // #D2691E
  [160, 82, 45],   // #A0522D
  [112, 64, 32],   // #704020
  [64, 39, 25],    // #402719
  [26, 26, 26],    // #1A1A1A
]

const MIN_LAND = ATLAS_RELIEF_OCEAN_CUTOFF + ATLAS_RELIEF_BAND_MARGIN
const MAX_LAND = ATLAS_RELIEF_BAND_ELEVATIONS[ATLAS_RELIEF_BAND_ELEVATIONS.length - 1]

if (!fs.existsSync(INPUT)) {
  console.error(`Arquivo não encontrado: ${INPUT}`)
  process.exit(1)
}

const meta = await sharp(INPUT).metadata()
if (!meta.width || !meta.height || meta.width !== meta.height * 2) {
  throw new Error(`A arte do relevo precisa ser equiretangular 2:1 (recebido ${meta.width}×${meta.height}).`)
}
if (!meta.hasAlpha) {
  throw new Error('A arte do relevo precisa de transparência (canal alfa) para separar o oceano.')
}

// A grade usa a resolução nativa da arte (8192×4096): o z4 Mercator tem
// exatamente a mesma largura em pixels, então não há perda nem interpolação
// horizontal desnecessária.
const W = meta.width
const H = meta.height
const CELLS = W * H

console.log(`Lendo ${INPUT} (${W}×${H})...`)
let { data: source, info } = await sharp(INPUT)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
if (info.channels !== 4) throw new Error(`Canais inesperados na arte: ${info.channels}`)

// ── 1) Classificação das faixas (0–9) e do oceano (10) ─────────────────────
const band = new Uint8Array(CELLS)
const colorCache = new Int8Array(1 << 24).fill(-1)
const bandCounts = new Array(SOURCE_PALETTE.length).fill(0)
let oceanCells = 0

for (let i = 0, offset = 0; i < CELLS; i += 1, offset += 4) {
  if (source[offset + 3] < 128) {
    band[i] = OCEAN
    oceanCells += 1
    continue
  }
  const r = source[offset]
  const g = source[offset + 1]
  const b = source[offset + 2]
  const key = (r << 16) | (g << 8) | b
  let value = colorCache[key]
  if (value < 0) {
    let best = 0
    let bestDistance = Infinity
    for (let k = 0; k < SOURCE_PALETTE.length; k += 1) {
      const p = SOURCE_PALETTE[k]
      const dr = r - p[0]
      const dg = g - p[1]
      const db = b - p[2]
      const distance = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11
      if (distance < bestDistance) { bestDistance = distance; best = k }
    }
    value = best
    colorCache[key] = value
  }
  band[i] = value
  bandCounts[value] += 1
}
colorCache.fill(-1)
source = null

const landCells = CELLS - oceanCells
console.log(`  terra ${(100 * landCells / CELLS).toFixed(1)}% · oceano ${(100 * oceanCells / CELLS).toFixed(1)}%`)
console.log('  cobertura por faixa:', bandCounts.map((count, i) => `${i}:${(100 * count / landCells).toFixed(1)}%`).join(' '))

// ── 2) Heightmap contínuo por faixa ────────────────────────────────────────
// Para cada faixa, uma transformada de distância exata (Felzenszwalb–
// Huttenlocher) dá a distância ao contorno inferior e ao superior. A elevação
// interpola entre os limiares pela razão dLow/(dLow+dHigh); componentes sem
// faixa acima recebem um perfil de cume arredondado pela própria distância.
const INF = 1e9
const height = new Float32Array(CELLS)
const visited = new Uint8Array(CELLS)
const queue = new Int32Array(CELLS)
const squared = new Uint32Array(CELLS)
const maskLow = new Uint8Array(CELLS)
const maskHigh = new Uint8Array(CELLS)
const distLow = new Float32Array(CELLS)
const distHigh = new Float32Array(CELLS)

const columnF = new Float64Array(H)
const columnD = new Float64Array(H)
const envelopeV = new Int32Array(H)
const envelopeZ = new Float64Array(H + 1)

// Distância euclidiana exata a partir de uma máscara, em pixels da arte.
function distanceTransform(mask, out) {
  // Passada horizontal: distância quadrada ao pixel de origem mais próximo na
  // mesma linha (duas varreduras).
  for (let y = 0; y < H; y += 1) {
    const row = y * W
    let last = -1
    for (let x = 0; x < W; x += 1) {
      if (mask[row + x]) last = x
      squared[row + x] = last < 0 ? INF : (x - last) * (x - last)
    }
    last = -1
    for (let x = W - 1; x >= 0; x -= 1) {
      if (mask[row + x]) last = x
      if (last >= 0) {
        const dx = last - x
        const value = dx * dx
        if (value < squared[row + x]) squared[row + x] = value
      }
    }
  }

  // Passada vertical: envelope de parábolas de Felzenszwalb–Huttenlocher.
  for (let x = 0; x < W; x += 1) {
    for (let y = 0; y < H; y += 1) columnF[y] = squared[y * W + x]
    let k = 0
    envelopeV[0] = 0
    envelopeZ[0] = -Infinity
    envelopeZ[1] = Infinity
    for (let q = 1; q < H; q += 1) {
      const fq = columnF[q]
      const q2 = q * q
      let s = (fq + q2 - (columnF[envelopeV[k]] + envelopeV[k] * envelopeV[k]))
        / (2 * q - 2 * envelopeV[k])
      while (s <= envelopeZ[k]) {
        k -= 1
        s = (fq + q2 - (columnF[envelopeV[k]] + envelopeV[k] * envelopeV[k]))
          / (2 * q - 2 * envelopeV[k])
      }
      k += 1
      envelopeV[k] = q
      envelopeZ[k] = s
      envelopeZ[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < H; q += 1) {
      while (envelopeZ[k + 1] < q) k += 1
      const p = envelopeV[k]
      const dy = q - p
      columnD[q] = dy * dy + columnF[p]
    }
    for (let y = 0; y < H; y += 1) out[y * W + x] = Math.sqrt(columnD[y])
  }
}

function bandBounds(b) {
  return {
    low: b === 0 ? ATLAS_RELIEF_OCEAN_CUTOFF : ATLAS_RELIEF_BAND_THRESHOLDS[b - 1],
    high: b === 9 ? MAX_LAND : ATLAS_RELIEF_BAND_THRESHOLDS[b],
  }
}

console.log('Gerando heightmap contínuo...')
for (let b = 0; b <= 9; b += 1) {
  const started = Date.now()
  let hasHigh = false
  for (let i = 0; i < CELLS; i += 1) {
    const value = band[i]
    maskLow[i] = value === OCEAN || value < b ? 1 : 0
    if (value > b && value <= 9) {
      maskHigh[i] = 1
      hasHigh = true
    } else {
      maskHigh[i] = 0
    }
  }
  distanceTransform(maskLow, distLow)
  if (hasHigh) distanceTransform(maskHigh, distHigh)

  const { low, high } = bandBounds(b)
  const base = low + ATLAS_RELIEF_BAND_MARGIN
  const span = high - low - 2 * ATLAS_RELIEF_BAND_MARGIN
  const domeTarget = b === 9 ? MAX_LAND : high - ATLAS_RELIEF_BAND_MARGIN
  const domeRange = domeTarget - base

  visited.fill(0)
  let components = 0
  let domes = 0
  for (let start = 0; start < CELLS; start += 1) {
    if (band[start] !== b || visited[start]) continue
    components += 1
    let head = 0
    let tail = 0
    let hasAbove = false
    let maxLow = 0
    queue[tail] = start
    tail += 1
    visited[start] = 1
    while (head < tail) {
      const i = queue[head]
      head += 1
      const dl = distLow[i]
      if (dl > maxLow) maxLow = dl
      const y = (i / W) | 0
      const x = i - y * W
      if (x > 0) {
        const n = i - 1
        const nb = band[n]
        if (nb === b) {
          if (!visited[n]) { visited[n] = 1; queue[tail] = n; tail += 1 }
        } else if (nb > b && nb <= 9) hasAbove = true
      }
      if (x < W - 1) {
        const n = i + 1
        const nb = band[n]
        if (nb === b) {
          if (!visited[n]) { visited[n] = 1; queue[tail] = n; tail += 1 }
        } else if (nb > b && nb <= 9) hasAbove = true
      }
      if (y > 0) {
        const n = i - W
        const nb = band[n]
        if (nb === b) {
          if (!visited[n]) { visited[n] = 1; queue[tail] = n; tail += 1 }
        } else if (nb > b && nb <= 9) hasAbove = true
      }
      if (y < H - 1) {
        const n = i + W
        const nb = band[n]
        if (nb === b) {
          if (!visited[n]) { visited[n] = 1; queue[tail] = n; tail += 1 }
        } else if (nb > b && nb <= 9) hasAbove = true
      }
    }

    if (hasAbove) {
      for (let k = 0; k < tail; k += 1) {
        const i = queue[k]
        const dl = distLow[i]
        const t = dl / (dl + distHigh[i])
        height[i] = base + t * span
      }
    } else {
      domes += 1
      const radius = Math.max(maxLow, 1)
      for (let k = 0; k < tail; k += 1) {
        const i = queue[k]
        const u = Math.min(1, distLow[i] / radius)
        const t = Math.sin(Math.PI * 0.5 * u)
        height[i] = base + t * domeRange
      }
    }
  }
  console.log(`  faixa ${b}: ${components} componentes (${domes} cumes), ${Date.now() - started} ms`)
}

// Os tiles só precisam do heightmap; libera os buffers auxiliares.
maskLow.fill(0)
maskHigh.fill(0)
squared.fill(0)
distLow.fill(0)
distHigh.fill(0)
visited.fill(0)
queue.fill(0)
band.fill(0)

// ── 3) Amostragem equiretangular → Mercator e pirâmide de tiles ─────────────
const WORLD_PX = TS * 2 ** MAX_Z

function sampleLeafTile(tileX, tileY) {
  const heights = new Float32Array(TS * TS)
  const rowInfo = new Float64Array(TS * 2) // [y0, fy, ...]
  for (let py = 0; py < TS; py += 1) {
    const globalY = tileY * TS + py + 0.5
    const mercY = globalY / WORLD_PX
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * mercY)))
    const v = 0.5 - lat / Math.PI
    const gy = v * H - 0.5
    const y0raw = Math.floor(gy)
    rowInfo[py * 2] = y0raw
    rowInfo[py * 2 + 1] = gy - y0raw
  }
  for (let px = 0; px < TS; px += 1) {
    const globalX = tileX * TS + px + 0.5
    const u = globalX / WORLD_PX
    const gx = u * W - 0.5
    const x0raw = Math.floor(gx)
    const fx = gx - x0raw
    const x0 = ((x0raw % W) + W) % W
    const x1 = (x0 + 1) % W
    const wx0 = 1 - fx
    const wx1 = fx
    for (let py = 0; py < TS; py += 1) {
      const y0raw = rowInfo[py * 2]
      const fy = rowInfo[py * 2 + 1]
      const y0 = Math.max(0, Math.min(H - 1, y0raw))
      const y1 = Math.max(0, Math.min(H - 1, y0raw + 1))
      const row0 = y0 * W
      const row1 = y1 * W
      const w00 = wx0 * (1 - fy)
      const w10 = wx1 * (1 - fy)
      const w01 = wx0 * fy
      const w11 = wx1 * fy
      heights[py * TS + px] = height[row0 + x0] * w00 + height[row0 + x1] * w10
        + height[row1 + x0] * w01 + height[row1 + x1] * w11
    }
  }
  return heights
}

function combineChildren(children) {
  const heights = new Float32Array(TS * TS)
  const half = TS / 2
  // Ordem dos filhos: [NO, NE, SO, SE].
  for (let py = 0; py < TS; py += 1) {
    const south = py >= half ? 2 : 0
    const cy = (py % half) * 2
    for (let px = 0; px < TS; px += 1) {
      const child = children[south + (px >= half ? 1 : 0)]
      const cx = (px % half) * 2
      const a = cy * TS + cx
      const b = a + 1
      const c = a + TS
      const d = c + 1
      heights[py * TS + px] = (child[a] + child[b] + child[c] + child[d]) * 0.25
    }
  }
  return heights
}

let tilesWritten = 0
let totalBytes = 0
let minHeight = Infinity
let maxHeight = -Infinity

async function encodeAndWriteTile(z, tileX, tileY, heights) {
  const rgb = Buffer.alloc(TS * TS * 3)
  for (let i = 0, o = 0; i < TS * TS; i += 1, o += 3) {
    const nominal = heights[i]
    if (nominal < minHeight) minHeight = nominal
    if (nominal > maxHeight) maxHeight = nominal
    const [r, g, b] = encodeTerrainRgb(reliefDemElevation(nominal))
    rgb[o] = r
    rgb[o + 1] = g
    rgb[o + 2] = b
  }
  const dir = path.join(OUT_DIR, String(z), String(tileX))
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${tileY}.webp`)
  const result = await sharp(rgb, { raw: { width: TS, height: TS, channels: 3 } })
    .webp({ lossless: true, effort: 4 })
    .toFile(file)
  tilesWritten += 1
  totalBytes += result.size
  if (tilesWritten % 32 === 0) {
    process.stdout.write(`  ${tilesWritten} tiles...\r`)
  }
}

async function buildTile(z, tileX, tileY) {
  let heights
  if (z === MAX_Z) {
    heights = sampleLeafTile(tileX, tileY)
  } else {
    const children = []
    for (let dy = 0; dy < 2; dy += 1) {
      for (let dx = 0; dx < 2; dx += 1) {
        children.push(await buildTile(z + 1, tileX * 2 + dx, tileY * 2 + dy))
      }
    }
    heights = combineChildren(children)
  }
  if (z >= ATLAS_RELIEF_DEM_MIN_ZOOM) {
    await encodeAndWriteTile(z, tileX, tileY, heights)
  }
  return heights
}

console.log(`Gerando tiles DEM Mercator (zooms ${ATLAS_RELIEF_DEM_MIN_ZOOM}–${MAX_Z}, ${TS} px, WebP sem perda)...`)
fs.rmSync(OUT_DIR, { recursive: true, force: true })
fs.mkdirSync(OUT_DIR, { recursive: true })
await buildTile(ATLAS_RELIEF_DEM_MIN_ZOOM, 0, 0)
process.stdout.write('  ')

function countTiles() {
  let count = 0
  for (let z = ATLAS_RELIEF_DEM_MIN_ZOOM; z <= MAX_Z; z += 1) count += 4 ** z
  return count
}
console.log(`${tilesWritten} tiles, ${(totalBytes / 1024 / 1024).toFixed(2)} MB no total`)
console.log(`  altura nominal ${minHeight.toFixed(2)}..${maxHeight.toFixed(2)} m (escala ${ATLAS_RELIEF_HEIGHT_SCALE}× no DEM)`)

// ── 4) Conferência rápida de uma amostra de tiles ───────────────────────────
const sampleTile = path.join(OUT_DIR, String(MAX_Z), '9', '6.webp')
if (fs.existsSync(sampleTile)) {
  const decoded = await sharp(sampleTile).raw().toBuffer({ resolveWithObject: true })
  if (decoded.info.channels !== 3) throw new Error('Tile DEM deveria ter 3 canais.')
  let distinct = new Set()
  for (let i = 0; i < decoded.data.length; i += 3) {
    distinct.add((decoded.data[i] << 16) | (decoded.data[i + 1] << 8) | decoded.data[i + 2])
  }
  console.log(`  amostra ${MAX_Z}/9/6: ${distinct.size} elevações distintas`)
  distinct = null
}
if (tilesWritten !== countTiles()) {
  throw new Error(`Esperados ${countTiles()} tiles, gerados ${tilesWritten}.`)
}

fs.writeFileSync(path.join(OUT_DIR, 'LEIA-ME.txt'), [
  'Tiles do relevo 3D do Atlas (raster-dem, Terrain-RGB do Mapbox).',
  'Gerados por scripts/prepare-atlas-relief.mjs a partir de docs/atlas/Filtros/Relevo.png.',
  `Zooms ${ATLAS_RELIEF_DEM_MIN_ZOOM}–${MAX_Z}, tiles Mercator de ${TS} px, WebP sem perda.`,
  'Heightmap contínuo: cada faixa interpola entre os limiares pela distância aos contornos;',
  'componentes sem faixa acima viram cumes arredondados (sem ruído procedural).',
  `Oceano = 0 m; a rampa fica transparente abaixo de ${ATLAS_RELIEF_OCEAN_CUTOFF} m nominais.`,
  `Terra de ${MIN_LAND} m a ${MAX_LAND} m nominais, codificada com escala ${ATLAS_RELIEF_HEIGHT_SCALE}×`,
  'para o hillshade nativo; o exagero do terreno é dividido pela mesma escala.',
  '',
].join('\n'))

console.log(`OK ${OUT_DIR} (${tilesWritten} tiles, ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`)
console.log(`Faixa esperada depois de decodificar: oceano = faixa -1; terra ${MIN_LAND}..${MAX_LAND} m nominais.`)
