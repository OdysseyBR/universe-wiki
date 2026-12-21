// ─── Prepara a atmosfera e o clima simulado do Atlas ────────────────────────
// Uso:  node scripts/prepare-atlas-climate.mjs
// Opcional: ATLAS_SPINUP_DAYS=36 ATLAS_AVG_DAYS=12 (para calibração)
//
// Lê os tiles DEM Mercator do relevo 3D (public/atlas/relief-dem, zoom 3),
// reamostra para a grade equirretangular global de 720×360 do modelo, gera o
// vento climatológico ajustado pelo relevo (mass-consistente) e roda o
// spin-up offline com a MESMA `stepClimate` usada no Web Worker do site.
// Saída em public/atlas/climate/ (binários little-endian comprimidos em gzip):
//   elevation.bin.gz  elevação quantizada (u16, 0,25 m)
//   winds.bin.gz      vento u,v quantizado (i8, 0,25 m/s)
//   state.bin.gz      estado inicial (vapor, nuvens baixa/alta, chuva, solo)
//   climate.bin.gz    climatologia (chuva anual, aridez, cobertura baixa/alta)
//   manifest.json     dimensões, quantização, arquivos e estatísticas
//
// É um modelo reduzido 2.5D (não é um GCM 3D): o vento é diagnóstico e a
// microfísica/evaporação são parametrizações explícitas de shared/atlasClimate.js.

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import sharp from 'sharp'
import {
  ATLAS_CLIMATE_NLON, ATLAS_CLIMATE_NLAT, ATLAS_CLIMATE_CELL_COUNT,
  ATLAS_CLIMATE_DLON, ATLAS_CLIMATE_DLAT, ATLAS_CLIMATE_GRID_VERSION,
  ATLAS_CLIMATE_PARAMS, ATLAS_CLIMATE_QUANT, ATLAS_CLIMATE_CLASSES,
  ATLAS_CLIMATE_EARTH_RADIUS, climateClassForAridity,
  createClimateGrid, createClimateState, buildClimateWinds, stepClimate,
  buildClimatology, quantizeElevation, quantizeWinds, encodeStateBin,
  encodeClimateBin, cellIndex, formatSimulatedTime,
} from '../shared/atlasClimate.js'
import {
  ATLAS_RELIEF_DEM_TILE_SIZE, ATLAS_RELIEF_HEIGHT_SCALE,
  decodeTerrainRgb, reliefNominalElevation,
} from '../shared/atlasRelief.js'

const DEM_DIR = 'public/atlas/relief-dem'
const OUT_DIR = 'public/atlas/climate'
const DEM_ZOOM = 3 // 8×8 tiles de 512 px = 4096×4096 px Mercator
const DEM_TILES = 2 ** DEM_ZOOM
const DEM_WORLD = DEM_TILES * ATLAS_RELIEF_DEM_TILE_SIZE
const SPINUP_DAYS = Number(process.env.ATLAS_SPINUP_DAYS) > 0 ? Number(process.env.ATLAS_SPINUP_DAYS) : 36
const AVG_DAYS = Number(process.env.ATLAS_AVG_DAYS) > 0 ? Number(process.env.ATLAS_AVG_DAYS) : 12
const STEP_SECONDS = 6 * 3600
const MAX_LAT_DEM = 85.0511287798

if (AVG_DAYS > SPINUP_DAYS) throw new Error('ATLAS_AVG_DAYS não pode ser maior que ATLAS_SPINUP_DAYS.')

// ── 1) Elevação equirretangular a partir dos tiles DEM ──────────────────────
console.log(`Lendo tiles DEM (zoom ${DEM_ZOOM}, ${DEM_TILES}×${DEM_TILES})...`)
const mercator = new Float32Array(DEM_WORLD * DEM_WORLD)
for (let ty = 0; ty < DEM_TILES; ty += 1) {
  for (let tx = 0; tx < DEM_TILES; tx += 1) {
    const file = path.join(DEM_DIR, String(DEM_ZOOM), String(tx), `${ty}.webp`)
    if (!fs.existsSync(file)) throw new Error(`Tile DEM ausente: ${file}`)
    const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
    const baseX = tx * ATLAS_RELIEF_DEM_TILE_SIZE
    const baseY = ty * ATLAS_RELIEF_DEM_TILE_SIZE
    for (let py = 0; py < ATLAS_RELIEF_DEM_TILE_SIZE; py += 1) {
      for (let px = 0; px < ATLAS_RELIEF_DEM_TILE_SIZE; px += 1) {
        const o = (py * ATLAS_RELIEF_DEM_TILE_SIZE + px) * 3
        const nominal = reliefNominalElevation(decodeTerrainRgb(data[o], data[o + 1], data[o + 2]))
        mercator[(baseY + py) * DEM_WORLD + baseX + px] = Math.max(0, nominal)
      }
    }
  }
}

function sampleMercator(lat, lon) {
  const clampedLat = Math.max(-MAX_LAT_DEM, Math.min(MAX_LAT_DEM, lat))
  const latRad = clampedLat * Math.PI / 180
  const mercX = ((lon + 180) / 360) * DEM_WORLD - 0.5
  const mercY = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * DEM_WORLD - 0.5
  const x0raw = Math.floor(mercX)
  const y0raw = Math.max(0, Math.min(DEM_WORLD - 1, Math.floor(mercY)))
  const fx = mercX - x0raw
  const fy = Math.max(0, Math.min(1, mercY - Math.floor(mercY)))
  const x0 = ((x0raw % DEM_WORLD) + DEM_WORLD) % DEM_WORLD
  const x1 = (x0 + 1) % DEM_WORLD
  const y1 = Math.min(DEM_WORLD - 1, y0raw + 1)
  const a = mercator[y0raw * DEM_WORLD + x0] * (1 - fx) + mercator[y0raw * DEM_WORLD + x1] * fx
  const b = mercator[y1 * DEM_WORLD + x0] * (1 - fx) + mercator[y1 * DEM_WORLD + x1] * fx
  return a * (1 - fy) + b * fy
}

const elevation = new Float32Array(ATLAS_CLIMATE_CELL_COUNT)
let minElev = Infinity
let maxElev = 0
let landCells = 0
for (let j = 0; j < ATLAS_CLIMATE_NLAT; j += 1) {
  const lat = 90 - (j + 0.5) * ATLAS_CLIMATE_DLAT
  for (let i = 0; i < ATLAS_CLIMATE_NLON; i += 1) {
    const lon = -180 + (i + 0.5) * ATLAS_CLIMATE_DLON
    const h = sampleMercator(lat, lon)
    elevation[j * ATLAS_CLIMATE_NLON + i] = h
    if (h < minElev) minElev = h
    if (h > maxElev) maxElev = h
    if (h > ATLAS_CLIMATE_PARAMS.landThresholdM) landCells += 1
  }
}
mercator.fill(0)
console.log(`  grade ${ATLAS_CLIMATE_NLON}×${ATLAS_CLIMATE_NLAT}: elevação ${minElev.toFixed(2)}..${maxElev.toFixed(2)} m, terra ${(100 * landCells / ATLAS_CLIMATE_CELL_COUNT).toFixed(1)}%`)

// ── 2) Vento climatológico ajustado pelo relevo ─────────────────────────────
console.log('Gerando vento diagnóstico (climatológico + projeção livre de divergência)...')
const windStarted = Date.now()
const { u: windU, v: windV, uE: windUE, vN: windVN } = buildClimateWinds(elevation, { iterations: 140 })
let maxWind = 0
for (let i = 0; i < ATLAS_CLIMATE_CELL_COUNT; i += 1) {
  const speed = Math.hypot(windU[i], windV[i])
  if (speed > maxWind) maxWind = speed
}
console.log(`  vento pronto em ${((Date.now() - windStarted) / 1000).toFixed(1)} s; máximo ${maxWind.toFixed(1)} m/s`)

const grid = createClimateGrid({ elevation, u: windU, v: windV, uE: windUE, vN: windVN })
const state = createClimateState(grid)
const cflDt = grid.cfl / grid.maxRate
console.log(`  CFL: dt máximo ${cflDt.toFixed(0)} s; passo externo de ${STEP_SECONDS / 3600} h → ${Math.ceil(STEP_SECONDS / cflDt)} subpassos`)

// ── 3) Spin-up offline com a mesma física do runtime ─────────────────────────
const accumulators = {
  precip: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  cloudLow: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  cloudHigh: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  rain: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  vapor: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  coverLow: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  coverHigh: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
}
const totalSteps = Math.ceil(SPINUP_DAYS * 86400 / STEP_SECONDS)
const avgStartStep = Math.ceil((SPINUP_DAYS - AVG_DAYS) * 86400 / STEP_SECONDS)
const scratch = {
  deltaVapor: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  deltaLow: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
  deltaHigh: new Float32Array(ATLAS_CLIMATE_CELL_COUNT),
}
const started = Date.now()
let avgSeconds = 0
let lastPrecipMean = 0

function gridMeans(target) {
  let vapor = 0
  let low = 0
  let high = 0
  let rain = 0
  let soil = 0
  let soilLand = 0
  let landCount = 0
  for (let i = 0; i < ATLAS_CLIMATE_CELL_COUNT; i += 1) {
    vapor += target.vapor[i]
    low += target.cloudLow[i]
    high += target.cloudHigh[i]
    rain += target.rain[i]
    soil += target.soil[i]
    if (grid.land[i]) { soilLand += target.soil[i]; landCount += 1 }
  }
  const n = ATLAS_CLIMATE_CELL_COUNT
  return {
    vapor: vapor / n,
    low: low / n,
    high: high / n,
    rain: rain / n,
    soilLand: landCount ? soilLand / landCount : 0,
  }
}

for (let step = 0; step < totalSteps; step += 1) {
  const averaging = step >= avgStartStep
  const stats = stepClimate(grid, state, STEP_SECONDS, {
    averages: averaging ? accumulators : null,
    _scratch: scratch,
  })
  void stats
  if (averaging) avgSeconds += STEP_SECONDS
  lastPrecipMean = stats.precipitation
  const day = Math.round((step + 1) * STEP_SECONDS / 86400)
  const every = Math.max(1, Math.round(5 * 86400 / STEP_SECONDS))
  if ((step + 1) % every === 0 || step === totalSteps - 1) {
    const means = gridMeans(state)
    const elapsed = (Date.now() - started) / 1000
    console.log(
      `  dia ${String(day).padStart(3)} · vapor ${means.vapor.toFixed(1)} mm · nuvem baixa ${means.low.toFixed(2)} / alta ${means.high.toFixed(2)} mm · chuva ${means.rain.toFixed(2)} mm · solo ${means.soilLand.toFixed(0)} mm · ${elapsed.toFixed(1)} s`
    )
  }
}
void lastPrecipMean

// ── 4) Climatologia e estatísticas ───────────────────────────────────────────
const climate = buildClimatology(accumulators, avgSeconds, grid)
const n = ATLAS_CLIMATE_CELL_COUNT
let precipSum = 0
let precipMax = 0
let precipMin = Infinity
let landPrecipSum = 0
let landCount = 0
let oceanPrecipSum = 0
let oceanCount = 0
let lowCoverSum = 0
let highCoverSum = 0
let windSpeedSum = 0
const classCounts = { arido: 0, semi: 0, umido: 0 }
for (let i = 0; i < n; i += 1) {
  const p = climate.precipAnnual[i]
  precipSum += p
  if (p > precipMax) precipMax = p
  if (p < precipMin) precipMin = p
  if (grid.land[i]) {
    landPrecipSum += p
    landCount += 1
    classCounts[climateClassForAridity(climate.aridity[i]).id] += 1
  } else {
    oceanPrecipSum += p
    oceanCount += 1
  }
  lowCoverSum += climate.coverLow[i]
  highCoverSum += climate.coverHigh[i]
  windSpeedSum += Math.hypot(grid.u[i], grid.v[i])
}
const stats = {
  precipMeanAnnualMm: precipSum / n,
  precipLandMeanAnnualMm: landPrecipSum / Math.max(1, landCount),
  precipOceanMeanAnnualMm: oceanPrecipSum / Math.max(1, oceanCount),
  precipMinAnnualMm: precipMin,
  precipMaxAnnualMm: precipMax,
  coverLowMean: lowCoverSum / n,
  coverHighMean: highCoverSum / n,
  windSpeedMean: windSpeedSum / n,
  windSpeedMax: maxWind,
  landFraction: landCount / n,
  classesLandFraction: {
    arido: classCounts.arido / Math.max(1, landCount),
    semi: classCounts.semi / Math.max(1, landCount),
    umido: classCounts.umido / Math.max(1, landCount),
  },
}
console.log(`Clima (${formatSimulatedTime(avgSeconds / 86400)} de média): chuva global ${stats.precipMeanAnnualMm.toFixed(0)} mm/ano · terra ${stats.precipLandMeanAnnualMm.toFixed(0)} · oceano ${stats.precipOceanMeanAnnualMm.toFixed(0)} · máx ${stats.precipMaxAnnualMm.toFixed(0)} mm/ano`)
console.log(`  cobertura média baixa ${(stats.coverLowMean * 100).toFixed(1)}% · alta ${(stats.coverHighMean * 100).toFixed(1)}% · classes na terra árido ${(stats.classesLandFraction.arido * 100).toFixed(0)}% / semiárido ${(stats.classesLandFraction.semi * 100).toFixed(0)}% / úmido ${(stats.classesLandFraction.umido * 100).toFixed(0)}%`)

// ── 5) Arquivos compactados ──────────────────────────────────────────────────
fs.mkdirSync(OUT_DIR, { recursive: true })
function writeGzip(name, buffer) {
  const gz = zlib.gzipSync(Buffer.from(buffer), { level: 9 })
  fs.writeFileSync(path.join(OUT_DIR, name), gz)
  return gz.length
}

const rawBytes = {
  elevation: ATLAS_CLIMATE_CELL_COUNT * 2,
  winds: ATLAS_CLIMATE_CELL_COUNT * 4,
  state: encodeStateBin(state).byteLength,
  climate: encodeClimateBin(climate).byteLength,
}
const sizes = {
  elevation: writeGzip('elevation.bin.gz', quantizeElevation(elevation).buffer),
  winds: writeGzip('winds.bin.gz', quantizeWinds(grid.u, grid.v, grid.uE, grid.vN).buffer),
  state: writeGzip('state.bin.gz', encodeStateBin(state)),
  climate: writeGzip('climate.bin.gz', encodeClimateBin(climate)),
}
const totalSize = Object.values(sizes).reduce((a, b) => a + b, 0)
const manifest = {
  version: ATLAS_CLIMATE_GRID_VERSION,
  generatedAt: new Date().toISOString(),
  generator: 'scripts/prepare-atlas-climate.mjs',
  model: '2.5D coluna reduzida (vento diagnóstico, duas camadas de nuvem, Kessler, orografia, solo)',
  grid: {
    nlon: ATLAS_CLIMATE_NLON,
    nlat: ATLAS_CLIMATE_NLAT,
    dlonDeg: ATLAS_CLIMATE_DLON,
    dlatDeg: ATLAS_CLIMATE_DLAT,
    rowOrder: 'north-to-south',
    lonOrder: 'west-to-east',
    earthRadiusM: ATLAS_CLIMATE_EARTH_RADIUS,
  },
  files: {
    elevation: '/atlas/climate/elevation.bin.gz',
    winds: '/atlas/climate/winds.bin.gz',
    state: '/atlas/climate/state.bin.gz',
    climate: '/atlas/climate/climate.bin.gz',
  },
  encoding: 'gzip; little-endian; layout em shared/atlasClimate.js',
  quantization: {
    elevationScale: ATLAS_CLIMATE_QUANT.elevationScale,
    windScale: ATLAS_CLIMATE_QUANT.windScale,
    vaporScale: ATLAS_CLIMATE_QUANT.vaporScale,
    cloudScale: ATLAS_CLIMATE_QUANT.cloudScale,
    rainScale: ATLAS_CLIMATE_QUANT.rainScale,
    soilScale: ATLAS_CLIMATE_QUANT.soilScale,
    precipScale: ATLAS_CLIMATE_QUANT.precipScale,
    aridityScale: ATLAS_CLIMATE_QUANT.aridityScale,
    coverScale: ATLAS_CLIMATE_QUANT.coverScale,
  },
  spinup: {
    days: SPINUP_DAYS,
    averagingDays: AVG_DAYS,
    stepSeconds: STEP_SECONDS,
    cflSeconds: cflDt,
    runtimeStartDays: SPINUP_DAYS,
  },
  stats,
  classes: ATLAS_CLIMATE_CLASSES,
  sizes: { rawBytes, gzipBytes: sizes, totalGzipBytes: totalSize },
}
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

fs.writeFileSync(path.join(OUT_DIR, 'LEIA-ME.txt'), [
  'Atmosfera e clima simulado do Atlas de Valenmor (modelo reduzido 2.5D).',
  'Gerado por scripts/prepare-atlas-climate.mjs a partir dos tiles DEM do relevo 3D.',
  `Grade equirretangular global ${ATLAS_CLIMATE_NLON}×${ATLAS_CLIMATE_NLAT} (linha 0 = norte, coluna 0 = -179,75°).`,
  'Binários little-endian comprimidos em gzip:',
  '  elevation.bin.gz: u16, 0,25 m por unidade (elevação nominal).',
  '  winds.bin.gz: i8 intercalado u,v (centro) e uE,vN (faces), 0,25 m/s por unidade (vento diagnóstico mass-consistente).',
  '  state.bin.gz: vapor u16 (0,025 mm) + nuvem baixa/alta, chuva e solo u8.',
  '  climate.bin.gz: chuva anual u16 (mm/ano) + aridez e cobertura baixa/alta u8.',
  `Spin-up: ${SPINUP_DAYS} dias simulados; climatologia média dos últimos ${AVG_DAYS} dias.`,
  'O runtime continua a evolução a partir de state.bin.gz com a mesma stepClimate.',
  '',
].join('\n'))

console.log(`OK ${OUT_DIR}: ${(totalSize / 1024 / 1024).toFixed(2)} MB em gzip (${Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)} KB`).join(', ')}) · total ${((Date.now() - started + (windStarted - started)) / 1000).toFixed(1)} s`)
void cellIndex
void ATLAS_RELIEF_HEIGHT_SCALE
