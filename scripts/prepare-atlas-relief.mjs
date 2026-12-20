// ─── Prepara o relevo 3D do Atlas (pirâmide DEM) ────────────────────────────
// Uso:  node scripts/prepare-atlas-relief.mjs
//
// Lê a arte equiretangular 8192×4096 de docs/atlas/Filtros/Relevo.png, separa
// terra e oceano pelo canal alfa, converte as 10 faixas de cor em elevação
// contínua (suavizada) e grava uma pirâmide de tiles raster-dem Mercator em
// public/atlas/relief-dem/{z}/{x}/{y}.webp (zooms 0–4, 512 px, WebP sem perda,
// codificação Terrain-RGB do Mapbox).
//
// O oceano fica em 0 m (transparente na rampa) e a terra começa em 40 m; o topo
// chega a 1640 m. O exagero visual é aplicado pelo MapLibre (shared/atlasRelief.js).

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {
  ATLAS_RELIEF_BAND_ELEVATIONS, ATLAS_RELIEF_OCEAN_CUTOFF,
  ATLAS_RELIEF_DEM_TILE_SIZE, ATLAS_RELIEF_DEM_MIN_ZOOM, ATLAS_RELIEF_DEM_MAX_ZOOM,
  encodeTerrainRgb, bandForReliefElevation,
} from '../shared/atlasRelief.js'

const INPUT = 'docs/atlas/Filtros/Relevo.png'
const OUT_DIR = 'public/atlas/relief-dem'
const GRID_MAX_W = 4096 // grade equiretangular de alturas (fonte / 2)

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

const MIN_LAND = ATLAS_RELIEF_BAND_ELEVATIONS[0]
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

const scale = Math.max(1, Math.round(meta.width / GRID_MAX_W))
const W = Math.floor(meta.width / scale)
const H = Math.floor(meta.height / scale)
const samplesPerCell = scale * scale

console.log(`Lendo ${INPUT} (${meta.width}×${meta.height}) → grade de alturas ${W}×${H}...`)
const { data: source, info } = await sharp(INPUT)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
if (info.channels !== 4) throw new Error(`Canais inesperados na arte: ${info.channels}`)

// ── 1) Classificação das faixas e redução para a grade de alturas ───────────
const baseHeight = new Float32Array(W * H)
const landGrid = new Uint8Array(W * H)
const bandCounts = new Array(SOURCE_PALETTE.length).fill(0)
const colorCache = new Int8Array(1 << 24).fill(-1)
let oceanSamples = 0
let sourceSamples = 0

for (let gy = 0; gy < H; gy += 1) {
  for (let gx = 0; gx < W; gx += 1) {
    let sumHeight = 0
    let landCount = 0
    const sy0 = gy * scale
    const sx0 = gx * scale
    for (let dy = 0; dy < scale; dy += 1) {
      const sy = Math.min(meta.height - 1, sy0 + dy)
      let offset = (sy * meta.width + sx0) * 4
      for (let dx = 0; dx < scale; dx += 1, offset += 4) {
        sourceSamples += 1
        if (source[offset + 3] < 128) {
          oceanSamples += 1
          continue
        }
        const r = source[offset]
        const g = source[offset + 1]
        const b = source[offset + 2]
        const key = (r << 16) | (g << 8) | b
        let band = colorCache[key]
        if (band < 0) {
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
          band = best
          colorCache[key] = band
        }
        bandCounts[band] += 1
        sumHeight += ATLAS_RELIEF_BAND_ELEVATIONS[band]
        landCount += 1
      }
    }
    const index = gy * W + gx
    if (landCount * 2 >= samplesPerCell) {
      landGrid[index] = 1
      baseHeight[index] = Math.max(MIN_LAND, sumHeight / landCount)
    }
  }
}
console.log(`  terra ${(100 * (1 - oceanSamples / sourceSamples)).toFixed(1)}% · oceano ${(100 * oceanSamples / sourceSamples).toFixed(1)}%`)
console.log('  cobertura por faixa:', bandCounts.map((count, i) => `${i}:${(100 * count / (sourceSamples - oceanSamples)).toFixed(1)}%`).join(' '))

// ── 2) Suavização gaussiana só entre pixels de terra ────────────────────────
// Normaliza pelo peso de terra para o relevo não afundar perto da costa; o
// oceano continua exatamente 0 e a máscara de terra permanece nítida.
console.log('Suavizando o heightmap...')
const sigma = 1.6
const radius = Math.ceil(sigma * 2.5)
const kernel = []
for (let i = -radius; i <= radius; i += 1) kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)))
const kernelSum = kernel.reduce((a, b) => a + b, 0)
for (let i = 0; i < kernel.length; i += 1) kernel[i] /= kernelSum

const horizHeight = new Float32Array(W * H)
const horizLand = new Float32Array(W * H)
for (let y = 0; y < H; y += 1) {
  const row = y * W
  for (let x = 0; x < W; x += 1) {
    let sumH = 0
    let sumL = 0
    for (let k = -radius; k <= radius; k += 1) {
      let sx = x + k
      if (sx < 0) sx += W
      else if (sx >= W) sx -= W
      const weight = kernel[k + radius]
      const index = row + sx
      sumH += weight * baseHeight[index]
      sumL += weight * landGrid[index]
    }
    horizHeight[row + x] = sumH
    horizLand[row + x] = sumL
  }
}

const heightGrid = new Float32Array(W * H)
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const index = y * W + x
    if (!landGrid[index]) continue
    let sumH = 0
    let sumL = 0
    for (let k = -radius; k <= radius; k += 1) {
      let sy = y + k
      if (sy < 0) sy = 0
      else if (sy >= H) sy = H - 1
      const weight = kernel[k + radius]
      const rowIndex = sy * W + x
      sumH += weight * horizHeight[rowIndex]
      sumL += weight * horizLand[rowIndex]
    }
    if (sumL > 1e-6) {
      heightGrid[index] = Math.max(MIN_LAND, Math.min(MAX_LAND, sumH / sumL))
    } else {
      heightGrid[index] = MIN_LAND
    }
  }
}
colorCache.fill(-1)
baseHeight.fill(0)
horizHeight.fill(0)
horizLand.fill(0)

// ── 3) Amostragem equiretangular → Mercator e pirâmide de tiles ─────────────
// Cada tile carrega altura ponderada pela cobertura de terra e a cobertura em
// si. Ao reduzir 2×2, as duas médias são preservadas e a codificação normaliza
// pela cobertura: a costa continua seca e o oceano continua em 0 m.
const TS = ATLAS_RELIEF_DEM_TILE_SIZE
const MAX_Z = ATLAS_RELIEF_DEM_MAX_ZOOM
const WORLD_Z4 = TS * 2 ** MAX_Z

function sampleLeafTile(tileX, tileY) {
  const heights = new Float32Array(TS * TS)
  const lands = new Float32Array(TS * TS)
  const rowInfo = new Float64Array(TS * 2) // [y0, fy, ...]
  for (let py = 0; py < TS; py += 1) {
    const globalY = tileY * TS + py + 0.5
    const mercY = globalY / WORLD_Z4
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * mercY)))
    const v = 0.5 - lat / Math.PI
    const gy = v * H - 0.5
    const y0 = Math.floor(gy)
    rowInfo[py * 2] = y0
    rowInfo[py * 2 + 1] = gy - y0
  }
  for (let px = 0; px < TS; px += 1) {
    const globalX = tileX * TS + px + 0.5
    const u = globalX / WORLD_Z4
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
      const out = py * TS + px
      const i00 = row0 + x0
      const i10 = row0 + x1
      const i01 = row1 + x0
      const i11 = row1 + x1
      heights[out] = heightGrid[i00] * w00 + heightGrid[i10] * w10
        + heightGrid[i01] * w01 + heightGrid[i11] * w11
      lands[out] = landGrid[i00] * w00 + landGrid[i10] * w10
        + landGrid[i01] * w01 + landGrid[i11] * w11
    }
  }
  return { heights, lands }
}

function combineChildren(children) {
  const heights = new Float32Array(TS * TS)
  const lands = new Float32Array(TS * TS)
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
      const out = py * TS + px
      heights[out] = (child.heights[a] + child.heights[b] + child.heights[c] + child.heights[d]) * 0.25
      lands[out] = (child.lands[a] + child.lands[b] + child.lands[c] + child.lands[d]) * 0.25
    }
  }
  return { heights, lands }
}

let tilesWritten = 0
let totalBytes = 0

async function encodeAndWriteTile(z, tileX, tileY, tile) {
  const rgb = Buffer.alloc(TS * TS * 3)
  for (let i = 0; i < TS * TS; i += 1) {
    let elevation = 0
    const land = tile.lands[i]
    if (land >= 0.5) {
      elevation = Math.max(MIN_LAND, Math.min(MAX_LAND, tile.heights[i] / land))
    }
    const [r, g, b] = encodeTerrainRgb(elevation)
    const o = i * 3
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
  let tile
  if (z === MAX_Z) {
    tile = sampleLeafTile(tileX, tileY)
  } else {
    const children = []
    for (let dy = 0; dy < 2; dy += 1) {
      for (let dx = 0; dx < 2; dx += 1) {
        children.push(await buildTile(z + 1, tileX * 2 + dx, tileY * 2 + dy))
      }
    }
    tile = combineChildren(children)
  }
  if (z >= ATLAS_RELIEF_DEM_MIN_ZOOM) {
    await encodeAndWriteTile(z, tileX, tileY, tile)
  }
  return tile
}

console.log(`Gerando tiles DEM Mercator (zooms ${ATLAS_RELIEF_DEM_MIN_ZOOM}–${MAX_Z}, ${TS} px, WebP sem perda)...`)
fs.rmSync(OUT_DIR, { recursive: true, force: true })
fs.mkdirSync(OUT_DIR, { recursive: true })
// A árvore é gerada de baixo para cima: cada tile de zoom menor é a média dos
// quatro filhos, evitando aliasing no relevo visto de longe.
await buildTile(ATLAS_RELIEF_DEM_MIN_ZOOM, 0, 0)
function countTiles() {
  let count = 0
  for (let z = ATLAS_RELIEF_DEM_MIN_ZOOM; z <= MAX_Z; z += 1) count += 4 ** z
  return count
}
process.stdout.write('  ')
console.log(`${tilesWritten} tiles, ${(totalBytes / 1024 / 1024).toFixed(2)} MB no total`)

// ── 4) Conferência rápida de uma amostra de tiles ───────────────────────────
const sampleTile = path.join(OUT_DIR, String(MAX_Z), '8', '8.webp')
if (fs.existsSync(sampleTile)) {
  const decoded = await sharp(sampleTile).raw().toBuffer({ resolveWithObject: true })
  if (decoded.info.channels !== 3) throw new Error('Tile DEM deveria ter 3 canais.')
}
if (tilesWritten !== countTiles()) {
  throw new Error(`Esperados ${countTiles()} tiles, gerados ${tilesWritten}.`)
}

fs.writeFileSync(path.join(OUT_DIR, 'LEIA-ME.txt'), [
  'Tiles do relevo 3D do Atlas (raster-dem, Terrain-RGB do Mapbox).',
  'Gerados por scripts/prepare-atlas-relief.mjs a partir de docs/atlas/Filtros/Relevo.png.',
  `Zooms ${ATLAS_RELIEF_DEM_MIN_ZOOM}–${MAX_Z}, tiles Mercator de ${TS} px, WebP sem perda.`,
  `Oceano = 0 m (transparente abaixo de ${ATLAS_RELIEF_OCEAN_CUTOFF} m); terra de ${MIN_LAND} m a ${MAX_LAND} m.`,
  '',
].join('\n'))

console.log(`OK ${OUT_DIR} (${tilesWritten} tiles, ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`)
console.log(`Faixa esperada depois de decodificar: oceano = faixa -1; terra 40..${MAX_LAND} m → faixas ${bandForReliefElevation(40)}..${bandForReliefElevation(MAX_LAND)}.`)
