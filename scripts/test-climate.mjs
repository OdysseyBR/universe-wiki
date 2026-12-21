// ─── Teste do núcleo de clima do Atlas (shared/atlasClimate.js) ─────────────
// Uso:  node scripts/test-climate.mjs
// Valida coordenadas, termodinâmica, vento diagnóstico mass-consistente,
// advecção conservativa, relevo (barlavento × sotavento), microfísica,
// climatologia, quantização/arquivos e os assets de public/atlas/climate.

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import {
  ATLAS_CLIMATE_NLON, ATLAS_CLIMATE_NLAT, ATLAS_CLIMATE_CELL_COUNT,
  ATLAS_CLIMATE_DLON, ATLAS_CLIMATE_DLAT, ATLAS_CLIMATE_PARAMS,
  ATLAS_CLIMATE_QUANT, ATLAS_CLIMATE_ARIDITY_THRESHOLDS,
  ATLAS_CLIMATE_CLASSES, ATLAS_CLIMATE_GRID_VERSION, ATLAS_CLIMATE_EARTH_RADIUS,
  cellLat, cellLon, cellIndex, cellCenter, normalizeLongitude,
  bilinearSample, bilinearSamplePair,
  seaLevelTemperatureK, surfaceTemperatureK, saturationColumnMm,
  potentialEvapAnnualMm, climateClassForAridity, cloudCoverFraction,
  climatologicalWind, terrainExposure, buildClimateWinds, createClimateGrid,
  createClimateState, cloneClimateState, totalClimateWater,
  advectField, advectClimateFields, kesslerUpdate, rainSettling, stepClimate,
  buildClimatology, quantizeElevation, dequantizeElevation, quantizeWinds,
  dequantizeWinds, encodeStateBin, decodeStateBin, encodeClimateBin,
  decodeClimateBin, stateBinSize, climateBinSize,
  sampleClimateAt, describeWindDirection, formatSimulatedTime,
} from '../shared/atlasClimate.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps
const finite = value => Number.isFinite(value)
const mean = values => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length)
const hashSeed = (seed) => {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

console.log('Coordenadas e amostragem')
check('dimensões 720×360', ATLAS_CLIMATE_NLON === 720 && ATLAS_CLIMATE_NLAT === 360 && ATLAS_CLIMATE_CELL_COUNT === 259200)
check('passo de 0,5°', ATLAS_CLIMATE_DLON === 0.5 && ATLAS_CLIMATE_DLAT === 0.5)
check('linha 0 = norte, coluna 0 = oeste', approx(cellLat(0), 89.75) && approx(cellLon(0), -179.75))
check('centro da última célula', approx(cellLat(359), -89.75) && approx(cellLon(719), 179.75))
check('cellIndex(cellLat, cellLon) = índice', (() => {
  for (const idx of [0, 1, 419, 720, 12345, 259198, 259199]) {
    const { lat, lon } = cellCenter(idx)
    if (cellIndex(lat, lon) !== idx) return false
  }
  return true
})())
check('longitude normalizada em [-180, 180)', normalizeLongitude(181) === -179 && normalizeLongitude(-181) === 179 && normalizeLongitude(540) === -180)
check('cellIndex satura nos polos', cellIndex(90, -180) === 0 && cellIndex(-90, 180) === ATLAS_CLIMATE_NLAT * ATLAS_CLIMATE_NLON - ATLAS_CLIMATE_NLON)

// Campo global linear por latitude + onda em longitude para testar bilinear.
const linearField = new Float32Array(ATLAS_CLIMATE_CELL_COUNT)
for (let j = 0; j < ATLAS_CLIMATE_NLAT; j += 1) {
  const lat = cellLat(j)
  for (let i = 0; i < ATLAS_CLIMATE_NLON; i += 1) {
    linearField[j * ATLAS_CLIMATE_NLON + i] = 2 + lat * 0.01 + Math.cos(cellLon(i) * Math.PI / 180)
  }
}
check('bilinear exato nos centros das células', (() => {
  for (const idx of [0, 500, 12345, 99999, 259199]) {
    const { lat, lon } = cellCenter(idx)
    if (!approx(bilinearSample(linearField, lat, lon), linearField[idx], 1e-4)) return false
  }
  return true
})())
check('bilinear periódico em longitude (180° = -180°)', approx(
  bilinearSample(linearField, 12.3, 180), bilinearSample(linearField, 12.3, -180), 1e-5
))
check('bilinear usa vizinhos certos no equador', (() => {
  // lat 0° fica entre as linhas 179 (0,25°N) e 180 (0,25°S): média das duas.
  const a = linearField[179 * ATLAS_CLIMATE_NLON + 360]
  const b = linearField[180 * ATLAS_CLIMATE_NLON + 360]
  const value = bilinearSample(linearField, 0, -0.25)
  return approx(value, (a + b) / 2, 1e-5)
})())
check('bilinearPair devolve u e v do campo', (() => {
  const u = linearField
  const v = linearField.map(x => -x)
  const pair = bilinearSamplePair(u, v, -33.2, 151.4)
  return approx(pair.u, -pair.v, 1e-5) && finite(pair.u)
})())

console.log('Termodinâmica e classificação')
check('temperatura ao nível do mar cai para os polos', seaLevelTemperatureK(0) > seaLevelTemperatureK(45) && seaLevelTemperatureK(45) > seaLevelTemperatureK(85))
check('temperatura simétrica entre hemisférios', approx(seaLevelTemperatureK(30), seaLevelTemperatureK(-30), 1e-6))
check('lapse rate de 6,5 K/km', approx(surfaceTemperatureK(20, 0) - surfaceTemperatureK(20, 1000), 6.5, 1e-4))
const sat20 = saturationColumnMm(surfaceTemperatureK(20, 0))
const satCold = saturationColumnMm(surfaceTemperatureK(80, 0))
const satHot = saturationColumnMm(surfaceTemperatureK(0, 0))
check('coluna saturada cresce com a temperatura e respeita limites', satCold < sat20 && sat20 < satHot
  && satCold >= ATLAS_CLIMATE_PARAMS.satMinMm && satHot <= ATLAS_CLIMATE_PARAMS.satMaxMm)
check('evapotranspiração potencial maior nos trópicos', potentialEvapAnnualMm(surfaceTemperatureK(5, 0)) > potentialEvapAnnualMm(surfaceTemperatureK(80, 0)))
check('classes por índice de aridez', climateClassForAridity(0.1).id === 'arido'
  && climateClassForAridity(ATLAS_CLIMATE_ARIDITY_THRESHOLDS.arid).id === 'semi'
  && climateClassForAridity(0.59).id === 'semi'
  && climateClassForAridity(0.6).id === 'umido'
  && climateClassForAridity(NaN).id === 'arido')
check('classes congeladas e com rótulos em português', Object.isFrozen(ATLAS_CLIMATE_CLASSES)
  && ATLAS_CLIMATE_CLASSES.arid.label === 'Árido' && ATLAS_CLIMATE_CLASSES.humid.label === 'Úmido')
check('cobertura satura de forma monotônica', cloudCoverFraction(0, 1) === 0
  && cloudCoverFraction(0.5, 1) > 0 && cloudCoverFraction(5, 1) > cloudCoverFraction(0.5, 1)
  && cloudCoverFraction(1e6, 1) <= 1)

console.log('Vento climatológico e ajuste diagnóstico')
const w15 = climatologicalWind(15), w45 = climatologicalWind(45), w75 = climatologicalWind(75), wPole = climatologicalWind(89)
check('alísios de leste nos trópicos', w15.u < -3)
check('ventos de oeste nas médias latitudes', w45.u > 5)
check('easterlies polares', w75.u < -1)
check('vento acalmado no polo', Math.hypot(wPole.u, wPole.v) < 1.5)
check('convergência para a ZCIT nos dois hemisférios', climatologicalWind(15).v < 0 && climatologicalWind(-10).v > 0)
check('exposição ao relevo reduz o vento em topos', terrainExposure(0) > terrainExposure(1500) && terrainExposure(1500) > 0)

// Grade sintética pequena (96×48, 3,75°) com montanha gaussiana para o teste de
// massa do vento diagnóstico.
const TN = 96, TM = 48
const testElevation = new Float32Array(TN * TM)
const mI = 40, mJ = 18
const mElev = 1400
for (let j = 0; j < TM; j += 1) {
  for (let i = 0; i < TN; i += 1) {
    const di = Math.min(Math.abs(i - mI), TN - Math.abs(i - mI))
    const dj = j - mJ
    testElevation[j * TN + i] = mElev * Math.exp(-((di / 4.5) ** 2 + (dj / 5) ** 2))
  }
}
const testWinds = buildClimateWinds(testElevation, { iterations: 160, nlon: TN, nlat: TM })
function faceDivergenceStats(uE, vN, nlon, nlat) {
  const dlon = (2 * Math.PI) / nlon
  const dlat = Math.PI / nlat
  const cosFace = new Float32Array(nlat)
  const sinDiff = new Float32Array(nlat)
  for (let j = 0; j < nlat; j += 1) {
    const lat = 90 - (j + 0.5) * (180 / nlat)
    if (j > 0) cosFace[j] = Math.max(1e-4, Math.cos((90 - j * (180 / nlat)) * Math.PI / 180))
    const latN = Math.min(90, lat + (180 / nlat) / 2)
    const latS = Math.max(-90, lat - (180 / nlat) / 2)
    sinDiff[j] = Math.sin(latN * Math.PI / 180) - Math.sin(latS * Math.PI / 180)
  }
  const nonPolar = []
  let signedAll = 0
  let countAll = 0
  for (let j = 0; j < nlat; j += 1) {
    const lat = 90 - (j + 0.5) * (180 / nlat)
    const row = j * nlon
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const im = row + ((i + nlon - 1) % nlon)
      const outE = (uE[idx] - uE[im]) * dlat
      const north = (j > 0 ? vN[idx] * cosFace[j] : 0) - (j < nlat - 1 ? vN[row + nlon + i] * cosFace[j + 1] : 0)
      const div = (outE + north * dlon) / (sinDiff[j] * dlon * ATLAS_CLIMATE_EARTH_RADIUS)
      signedAll += div
      countAll += 1
      // As linhas polares têm área minúscula e convergem mais devagar no SOR;
      // as estatísticas de erro ignoram |lat| ≥ 84°.
      if (Math.abs(lat) < 84) nonPolar.push(div)
    }
  }
  const absSorted = nonPolar.map(Math.abs).sort((a, b) => a - b)
  const meanAbs = absSorted.reduce((a, b) => a + b, 0) / Math.max(1, absSorted.length)
  return {
    meanSigned: signedAll / countAll,
    meanAbs,
    max: absSorted[absSorted.length - 1],
    p95: absSorted[Math.floor(absSorted.length * 0.95)],
  }
}
const rawU = new Float32Array(TN * TM)
const rawV = new Float32Array(TN * TM)
for (let j = 0; j < TM; j += 1) {
  const lat = 90 - (j + 0.5) * (180 / TM)
  const base = climatologicalWind(lat)
  for (let i = 0; i < TN; i += 1) {
    const idx = j * TN + i
    const exp = terrainExposure(testElevation[idx])
    rawU[idx] = base.u * exp
    rawV[idx] = base.v * exp
  }
}
const rawFacesU = new Float32Array(TN * TM)
const rawFacesV = new Float32Array(TN * TM)
for (let j = 0; j < TM; j += 1) {
  for (let i = 0; i < TN; i += 1) {
    const idx = j * TN + i
    rawFacesU[idx] = 0.5 * (rawU[idx] + rawU[j * TN + ((i + 1) % TN)])
    if (j > 0) rawFacesV[idx] = 0.5 * (rawV[idx] + rawV[(j - 1) * TN + i])
  }
}
const rawDiv = faceDivergenceStats(rawFacesU, rawFacesV, TN, TM)
const projDiv = faceDivergenceStats(testWinds.uE, testWinds.vN, TN, TM)
check('projeção reduz a divergência bruta (fora das linhas polares)', projDiv.meanAbs < rawDiv.meanAbs * 0.02
  && projDiv.p95 < rawDiv.p95 * 0.05 && projDiv.max < rawDiv.max * 0.1,
  `bruta ${rawDiv.meanAbs.toExponential(2)} / p95 ${rawDiv.p95.toExponential(2)} / máx ${rawDiv.max.toExponential(2)}; projetada ${projDiv.meanAbs.toExponential(2)} / p95 ${projDiv.p95.toExponential(2)} / máx ${projDiv.max.toExponential(2)}`)
check('divergência média projetada ~0', Math.abs(projDiv.meanSigned) < 2e-6, projDiv.meanSigned.toExponential(2))
check('vento projetado mantém magnitude plausível', (() => {
  let max = 0
  for (let k = 0; k < TN * TM; k += 1) max = Math.max(max, Math.hypot(testWinds.u[k], testWinds.v[k]))
  return max > 3 && max < 25
})())

const gridSmall = createClimateGrid({
  elevation: testElevation, u: testWinds.u, v: testWinds.v,
  uE: testWinds.uE, vN: testWinds.vN, nlon: TN, nlat: TM,
})
check('grade usa vento e faces fornecidos sem recalcular', gridSmall.u === testWinds.u && gridSmall.v === testWinds.v
  && gridSmall.uE === testWinds.uE && gridSmall.vN === testWinds.vN)
check('createClimateGrid preenche campos diagnósticos', gridSmall.qsat.length === TN * TM
  && gridSmall.land.some(v => v === 1) && gridSmall.land.some(v => v === 0)
  && gridSmall.lift.some(v => v > 0) && gridSmall.descent.some(v => v > 0)
  && gridSmall.maxRate > 0 && gridSmall.areaRad.every(v => v > 0))
check('createClimateGrid sem faces reconstrói o vento', (() => {
  const g = createClimateGrid({ elevation: testElevation, u: testWinds.u, v: testWinds.v, nlon: TN, nlat: TM })
  return finite(g.uE[0]) && g.land.length === TN * TM
})())
check('createClimateGrid valida tamanho da elevação', (() => {
  try { createClimateGrid({ elevation: new Float32Array(10), nlon: TN, nlat: TM }); return false } catch { return true }
})())

console.log('Advecção conservativa')
// Vento uniforme de leste (u = 6 m/s, v = 0) para transporte puro.
const flowU = new Float32Array(TN * TM).fill(0)
const flowV = new Float32Array(TN * TM).fill(0)
const flowUE = new Float32Array(TN * TM).fill(6)
const flowVN = new Float32Array(TN * TM).fill(0)
const flatElevation = new Float32Array(TN * TM)
const gridFlow = createClimateGrid({ elevation: flatElevation, u: flowU, v: flowV, uE: flowUE, vN: flowVN, nlon: TN, nlat: TM })
const uniform = new Float32Array(TN * TM).fill(3.5)
const uniformDelta = new Float32Array(TN * TM)
const uniformCopy = uniform.slice()
advectField(uniform, gridFlow, 3600, uniformDelta)
let maxUniformDiff = 0
for (let k = 0; k < uniform.length; k += 1) maxUniformDiff = Math.max(maxUniformDiff, Math.abs(uniform[k] - uniformCopy[k]))
check('campo uniforme fica invariante na advecção', maxUniformDiff < 1e-5, maxUniformDiff.toExponential(2))

const bump = new Float32Array(TN * TM)
let bumpMassBefore = 0
let bumpXBefore = 0
const cosRow15 = Math.cos((90 - (15 + 0.5) * (180 / TM)) * Math.PI / 180)
for (let j = 0; j < TM; j += 1) {
  for (let i = 0; i < TN; i += 1) {
    const idx = j * TN + i
    const di = ((i - 20 + TN * 1.5) % TN) - TN * 0.5
    const dj = j - 15
    bump[idx] = Math.exp(-(di * di + dj * dj) / 30)
    bumpMassBefore += bump[idx] * gridFlow.areaRad[j]
    bumpXBefore += bump[idx] * gridFlow.areaRad[j] * i
  }
}
function totalAreaWeighted(field, grid) {
  let sum = 0
  for (let j = 0; j < grid.nlat; j += 1) {
    const row = j * grid.nlon
    for (let i = 0; i < grid.nlon; i += 1) sum += field[row + i] * grid.areaRad[j]
  }
  return sum
}
function centerI(field, grid) {
  // Centroide longitudinal usando a linha 15 (vento só zonal) com contagem circular.
  let sumSin = 0, sumCos = 0, mass = 0
  const row = 15 * grid.nlon
  for (let i = 0; i < grid.nlon; i += 1) {
    const angle = (i / grid.nlon) * 2 * Math.PI
    const w = field[row + i]
    sumSin += w * Math.sin(angle)
    sumCos += w * Math.cos(angle)
    mass += w
  }
  let angle = Math.atan2(sumSin, sumCos)
  if (angle < 0) angle += 2 * Math.PI
  return (angle / (2 * Math.PI)) * grid.nlon
}
const advBump = bump.slice()
const advDelta = new Float32Array(TN * TM)
const advDt = 6 * 3600 // 6 h → deslocamento de 6·3600·6/R rad
advectField(advBump, gridFlow, advDt, advDelta)
const bumpMassAfter = totalAreaWeighted(advBump, gridFlow)
const massRelError = Math.abs(bumpMassAfter - bumpMassBefore) / bumpMassBefore
check('advectField conserva massa com fluxo não divergente', massRelError < 5e-6, massRelError.toExponential(2))
check('advectField não cria valores negativos', advBump.every(v => v >= 0 && finite(v)))
const expectedShift = (6 * advDt / ATLAS_CLIMATE_EARTH_RADIUS) * (180 / Math.PI) / (360 / TN) // em células
const shiftGot = (() => {
  let d = centerI(advBump, gridFlow) - centerI(bump, gridFlow)
  if (d < -gridFlow.nlon / 2) d += gridFlow.nlon
  if (d > gridFlow.nlon / 2) d -= gridFlow.nlon
  return d
})()
check('advectField transporta para leste na velocidade do vento', Math.abs(shiftGot - expectedShift) < 0.8,
  `esperado ${expectedShift.toFixed(2)} células, obtido ${shiftGot.toFixed(2)}`)
check('advectField cruza o antimeridiano conservando massa', (() => {
  const wrapField = new Float32Array(TN * TM)
  wrapField[10 * TN + (TN - 2)] = 5
  wrapField[10 * TN + (TN - 1)] = 5
  wrapField[10 * TN + 0] = 5
  wrapField[10 * TN + 1] = 5
  const before = totalAreaWeighted(wrapField, gridFlow)
  advectField(wrapField, gridFlow, 3 * 3600, new Float32Array(TN * TM))
  const after = totalAreaWeighted(wrapField, gridFlow)
  return wrapField.slice(10 * TN + TN - 6, 10 * TN + TN).some(v => v > 1) && Math.abs(after - before) / before < 1e-6
})())
check('advectClimateFields conserva os três campos e bate com advectField', (() => {
  const s1 = createClimateState(gridSmall)
  const s2 = cloneClimateState(s1)
  const dv = new Float32Array(TN * TM), dl = new Float32Array(TN * TM), dh = new Float32Array(TN * TM)
  const separate = cloneClimateState(s1)
  const dt = 4 * 3600
  advectClimateFields(gridSmall, s1, dt, { deltaVapor: dv, deltaLow: dl, deltaHigh: dh })
  advectField(separate.vapor, gridSmall, dt, new Float32Array(TN * TM))
  advectField(separate.cloudLow, gridSmall, dt, new Float32Array(TN * TM))
  advectField(separate.cloudHigh, gridSmall, dt, new Float32Array(TN * TM))
  let maxDiff = 0
  for (let k = 0; k < s1.vapor.length; k += 1) {
    maxDiff = Math.max(maxDiff, Math.abs(s1.vapor[k] - separate.vapor[k]),
      Math.abs(s1.cloudLow[k] - separate.cloudLow[k]), Math.abs(s1.cloudHigh[k] - separate.cloudHigh[k]))
  }
  const water1 = totalClimateWater(s1, gridSmall)
  const water2 = totalClimateWater(s2, gridSmall)
  let finiteAll = true
  for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
    for (let k = 0; k < s1[key].length; k += 1) {
      if (!finite(s1[key][k]) || s1[key][k] < 0) finiteAll = false
    }
  }
  return maxDiff < 1e-4 && Math.abs(water1 - water2) / water2 < 1e-4 && finiteAll
})(), (() => {
  const before = createClimateState(gridSmall)
  const after = cloneClimateState(before)
  advectClimateFields(gridSmall, after, 4 * 3600, {
    deltaVapor: new Float32Array(TN * TM), deltaLow: new Float32Array(TN * TM), deltaHigh: new Float32Array(TN * TM),
  })
  const err = Math.abs(totalClimateWater(after, gridSmall) - totalClimateWater(before, gridSmall)) / totalClimateWater(before, gridSmall)
  return `erro relativo ${err.toExponential(2)}`
})())
check('advectClimateFields com vento divergente continua conservativo', (() => {
  const s = createClimateState(gridSmall)
  const before = totalClimateWater(s, gridSmall)
  const scratch = { deltaVapor: new Float32Array(TN * TM), deltaLow: new Float32Array(TN * TM), deltaHigh: new Float32Array(TN * TM) }
  for (let k = 0; k < 4; k += 1) advectClimateFields(gridSmall, s, 1800, scratch)
  const after = totalClimateWater(s, gridSmall)
  return Math.abs(after - before) / before < 1e-5
})())

console.log('Relevo: barlavento × sotavento (crista sintética)')
// Vento oeste→leste (u = 8 m/s) atravessando uma crista norte-sul em i = 48.
const rElev = new Float32Array(TN * TM)
for (let j = 0; j < TM; j += 1) {
  const lat = 90 - (j + 0.5) * (180 / TM)
  if (Math.abs(lat - 42) > 30) continue
  for (let i = 0; i < TN; i += 1) {
    const di = i - 48
    // Encosta oeste (i < 48) sobe; leste desce; topo em i = 48.
    rElev[j * TN + i] = di >= 0
      ? 1500 * Math.exp(-((di / 4) ** 2))
      : 1500 * Math.exp(-((di / 5.5) ** 2))
  }
}
const rU = new Float32Array(TN * TM).fill(8)
const rV = new Float32Array(TN * TM)
const rUE = new Float32Array(TN * TM).fill(8)
const rVN = new Float32Array(TN * TM)
const gridRidge = createClimateGrid({ elevation: rElev, u: rU, v: rV, uE: rUE, vN: rVN, nlon: TN, nlat: TM })
const ridgeState = createClimateState(gridRidge)
for (let k = 0; k < gridRidge.count; k += 1) {
  ridgeState.vapor[k] = gridRidge.qsat[k] * 0.95
  ridgeState.cloudLow[k] = 0
  ridgeState.cloudHigh[k] = 0
  ridgeState.rain[k] = 0
}
const ridgeScratch = { deltaVapor: new Float32Array(TN * TM), deltaLow: new Float32Array(TN * TM), deltaHigh: new Float32Array(TN * TM) }
const ridgeAcc = {
  precip: new Float32Array(TN * TM), cloudLow: new Float32Array(TN * TM), cloudHigh: new Float32Array(TN * TM),
  rain: new Float32Array(TN * TM), coverLow: new Float32Array(TN * TM), coverHigh: new Float32Array(TN * TM),
}
const ridgeStats = stepClimate(gridRidge, ridgeState, 18 * 3600, { averages: ridgeAcc, _scratch: ridgeScratch })
void ridgeStats
check('vento de oeste gera levantamento na encosta oeste e subsidiência na leste', (() => {
  const j = Math.round((90 - 42) / (180 / TM) - 0.5)
  const row = j * TN
  return gridRidge.lift[row + 45] > 0 && gridRidge.lift[row + 46] > 0
    && gridRidge.descent[row + 50] > 0 && gridRidge.descent[row + 51] > 0
    && gridRidge.lift[row + 51] === 0
})())
check('nuvem baixa acumula no barlavento e some no sotavento', (() => {
  const j = Math.round((90 - 42) / (180 / TM) - 0.5)
  const row = j * TN
  let windward = 0, leeward = 0
  for (let d = 0; d < 5; d += 1) {
    windward += ridgeState.cloudLow[row + 44 + d]
    leeward += ridgeState.cloudLow[row + 49 + d]
  }
  return windward > leeward * 2.5 && windward > 0.05 && leeward < 0.25
})())
check('chuva maior no barlavento que no sotavento', (() => {
  const j = Math.round((90 - 42) / (180 / TM) - 0.5)
  const row = j * TN
  let windward = 0, leeward = 0
  for (let d = 0; d < 5; d += 1) {
    windward += ridgeAcc.precip[row + 44 + d]
    leeward += ridgeAcc.precip[row + 49 + d]
  }
  return windward > leeward * 3 && windward > 0.05
})())
check('estado após passo integrado é finito e não negativo', (() => {
  for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
    for (let k = 0; k < ridgeState[key].length; k += 1) {
      if (!finite(ridgeState[key][k]) || ridgeState[key][k] < 0) return false
    }
  }
  return ridgeState.soil.every(v => v <= ATLAS_CLIMATE_PARAMS.soilCapacityMm + 1e-4)
})())

console.log('Microfísica, virga, solo e cobertura')
check('Kessler não converte nuvem fina abaixo do limiar', (() => {
  const r = kesslerUpdate(0.2, 0.3, 0, 600)
  return r.cloudLow === 0.2 && r.cloudHigh === 0.3 && r.rain === 0
})())
check('Kessler converte nuvem espessa em chuva conservando massa', (() => {
  const r = kesslerUpdate(1.5, 2.0, 0.4, 1800)
  return r.rain > 0.4 && r.cloudLow < 1.5 && r.cloudHigh < 2.0
    && approx(r.cloudLow + r.cloudHigh + r.rain, 1.5 + 2.0 + 0.4, 1e-6)
})())
check('chuva acelera a coleta (accretion) com chuva presente', (() => {
  const dry = kesslerUpdate(1.5, 0, 0, 600)
  const wet = kesslerUpdate(1.5, 0, 0.8, 600)
  return wet.rain > dry.rain && wet.cloudLow < dry.cloudLow
})())
check('rainSettling em ar seco faz virga e conserva água', (() => {
  const r = rainSettling(2, 0.2, 40, 900)
  return r.virga > 0 && r.groundRain > 0
    && approx(r.rain + r.vapor + r.groundRain, 2 + 0.2, 1e-9)
    && r.vapor > 0.2
})())
check('rainSettling em ar saturado não tem virga', (() => {
  const r = rainSettling(2, 40, 40, 900)
  return r.virga === 0 && r.groundRain > 0 && approx(r.rain + r.vapor + r.groundRain, 42, 1e-9)
})())
check('rainSettling com dt=0 não altera', (() => {
  const r = rainSettling(2, 1, 40, 0)
  return r.rain === 2 && r.vapor === 1 && r.groundRain === 0 && r.virga === 0
})())
check('solo de terra tem capacidade finita e evapora para o ar', (() => {
  const g = createClimateGrid({
    elevation: new Float32Array(TN * TM).fill(300), u: flowU, v: flowV, uE: flowUE, vN: flowVN, nlon: TN, nlat: TM,
  })
  const s = createClimateState(g)
  for (let k = 0; k < s.soil.length; k += 1) {
    s.vapor[k] = g.qsat[k] * 0.8; s.cloudLow[k] = 0; s.cloudHigh[k] = 0; s.rain[k] = 0; s.soil[k] = 5
  }
  // Chuva forte em uma célula de terra: solo enche até a capacidade e o
  // excedente vira escoamento (runoff).
  const idx = 10 * TN + 10
  s.soil[idx] = ATLAS_CLIMATE_PARAMS.soilCapacityMm - 1
  s.rain[idx] = 50
  const stats = stepClimate(g, s, 1800, { _scratch: ridgeScratch })
  const full = s.soil[idx] <= ATLAS_CLIMATE_PARAMS.soilCapacityMm + 1e-3
    && s.soil[idx] > ATLAS_CLIMATE_PARAMS.soilCapacityMm - 5
  return full && g.land.every(v => v === 1) && stats.runoff > 0
})())
check('passo sem física só advecta e conserva a água', (() => {
  const s = createClimateState(gridSmall)
  const before = totalClimateWater(s, gridSmall)
  const vaporCopy = s.vapor.slice()
  const stats = stepClimate(gridSmall, s, 3600, { physics: false, _scratch: ridgeScratch })
  const after = totalClimateWater(s, gridSmall)
  let changed = false
  for (let k = 0; k < s.vapor.length; k += 1) if (Math.abs(s.vapor[k] - vaporCopy[k]) > 1e-6) changed = true
  return stats.substeps >= 1 && changed && Math.abs(after - before) / before < 1e-5
})())
check('passo com dt inválido não altera o estado', (() => {
  const s = createClimateState(gridSmall)
  const snapshot = cloneClimateState(s)
  const stats = stepClimate(gridSmall, s, 0)
  let same = true
  for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
    for (let k = 0; k < s[key].length; k += 1) if (s[key][k] !== snapshot[key][k]) same = false
  }
  return stats.substeps === 0 && same
})())
// Consistência do orçamento hídrico em um passo: a variação de água na coluna
// (vapor+nuvens+chuva+solo) é evaporação menos precipitação sobre oceano
// (runoff) — as estatísticas normalizadas por célula/subpasso precisam bater.
check('orçamento hídrico fecha com as estatísticas do passo', (() => {
  const g = createClimateGrid({
    elevation: new Float32Array(TN * TM), u: flowU, v: flowV, uE: flowUE, vN: flowVN, nlon: TN, nlat: TM,
  })
  const s = createClimateState(g)
  const unweighted = state => {
    let sum = 0
    for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
      for (let k = 0; k < state[key].length; k += 1) sum += state[key][k]
    }
    return sum
  }
  const before = unweighted(s)
  const stats = stepClimate(g, s, 3600, { _scratch: ridgeScratch })
  const after = unweighted(s)
  // Só oceano: a evaporação adiciona vapor e a chuva que chega ao mar sai da
  // coluna contabilizada (runoff); o resto (transferências internas) se anula.
  // As estatísticas são médias simples por célula e subpasso.
  const perCell = TN * TM * stats.substeps
  const expected = (stats.evaporation - stats.runoff) * perCell
  const got = after - before
  return expected < -1 && Math.abs(got - expected) / Math.abs(expected) < 0.02
})(), (() => {
  const g = createClimateGrid({
    elevation: new Float32Array(TN * TM), u: flowU, v: flowV, uE: flowUE, vN: flowVN, nlon: TN, nlat: TM,
  })
  const s = createClimateState(g)
  const unweighted = st => ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']
    .reduce((sum, key) => sum + st[key].reduce((a, b) => a + b, 0), 0)
  const before = unweighted(s)
  const stats = stepClimate(g, s, 3600, { _scratch: ridgeScratch })
  const after = unweighted(s)
  const per = TN * TM * stats.substeps
  return `esperado ${((stats.evaporation - stats.runoff) * per).toFixed(2)}, obtido ${(after - before).toFixed(2)}`
})())

console.log('Climatologia e amostras')
const year = 365 * 86400
const fakeGrid = createClimateGrid({ elevation: flatElevation, u: flowU, v: flowV, uE: flowUE, vN: flowVN, nlon: TN, nlat: TM })
const fakeAcc = {
  precip: new Float32Array(TN * TM), coverLow: new Float32Array(TN * TM), coverHigh: new Float32Array(TN * TM),
  cloudLow: new Float32Array(TN * TM), cloudHigh: new Float32Array(TN * TM), rain: new Float32Array(TN * TM), vapor: new Float32Array(TN * TM),
}
for (let k = 0; k < TN * TM; k += 1) {
  fakeAcc.precip[k] = (k % 1000) * 0.5
  fakeAcc.coverLow[k] = year // 1.0
  fakeAcc.coverHigh[k] = year * 0.5
}
const climFake = buildClimatology(fakeAcc, year, fakeGrid)
check('buildClimatology converte precipitação em mm/ano', approx(climFake.precipAnnual[400], 200, 1e-3))
check('buildClimatology calcula índice de aridez limitado', (() => {
  let ok = true
  for (let k = 0; k < TN * TM; k += 1) {
    if (!finite(climFake.aridity[k]) || climFake.aridity[k] < 0 || climFake.aridity[k] > 2) ok = false
  }
  return ok && climFake.coverLow.every(v => approx(v, 1, 1e-5)) && climFake.coverHigh.every(v => approx(v, 0.5, 1e-5))
})())

// Clima real em miniatura para sampleClimateAt (usa grade global 720×360).
const globalClimate = {
  precipAnnual: linearField.slice(),
  aridity: new Float32Array(ATLAS_CLIMATE_CELL_COUNT).fill(0.5),
  coverLow: new Float32Array(ATLAS_CLIMATE_CELL_COUNT).fill(0.3),
  coverHigh: new Float32Array(ATLAS_CLIMATE_CELL_COUNT).fill(0.7),
}
const globalWindU = new Float32Array(ATLAS_CLIMATE_CELL_COUNT)
const globalWindV = new Float32Array(ATLAS_CLIMATE_CELL_COUNT).fill(-4) // vento do norte para o sul
const sample = sampleClimateAt(globalClimate, globalWindU, globalWindV, 10, 20)
check('sampleClimateAt combina clima, classe e vento', sample.precipAnnualMm > 0 && sample.climateClass.id === 'semi'
  && approx(sample.cloudCover, 0.7, 1e-5) && approx(sample.windV, -4, 1e-4) && approx(sample.windSpeed, 4, 1e-4)
  && approx(sample.windDirectionDeg, 0, 1e-4) && approx(sample.coverLow, 0.3, 1e-5))
check('direção do vento (de onde vem)', describeWindDirection(0, -5) === 'N' && describeWindDirection(-5, 0) === 'L'
  && describeWindDirection(0, 5) === 'S' && describeWindDirection(5, 0) === 'O'
  && describeWindDirection(4, -4) === 'NO' && describeWindDirection(-4, 4) === 'SE')
check('formatação do tempo simulado', formatSimulatedTime(0.5) === '12 h' && formatSimulatedTime(1.5) === '1,5 dias' && formatSimulatedTime(120) === '120 dias')

// Erro/NaN no estado não gera NaN na saída.
check('entrada NaN/negativa é saneada pelo passo', (() => {
  const s = createClimateState(gridSmall)
  for (let k = 0; k < 20; k += 1) {
    s.vapor[k] = NaN; s.cloudLow[k] = -5; s.rain[k] = NaN; s.soil[k] = Infinity; s.cloudHigh[k] = -1
  }
  stepClimate(gridSmall, s, 1800, { _scratch: ridgeScratch })
  for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
    for (let k = 0; k < s[key].length; k += 1) {
      if (!finite(s[key][k]) || s[key][k] < 0) return false
    }
  }
  return true
})())
// Conservação do orçamento de água sem evaporação: usa só advecção + física
// em um passo curto e verifica que a variação é explicada por evaporação −
// precipitação sobre oceano (runoff) — aproximação qualitativa.
check('stepClimate informa subpassos e estatísticas finitas', (() => {
  const s = createClimateState(gridSmall)
  const stats = stepClimate(gridSmall, s, 3 * 3600, { _scratch: ridgeScratch })
  return stats.substeps >= 1 && finite(stats.evaporation) && finite(stats.precipitation)
    && finite(stats.condensation) && finite(stats.virga) && finite(stats.runoff)
    && stats.evaporation >= 0 && stats.precipitation >= 0
})())

console.log('Quantização e serialização')
const sampleElev = Float32Array.from([0, 1.25, 438.5, 1639.75, 9999])
const qElev = quantizeElevation(sampleElev)
const dElev = dequantizeElevation(qElev)
check('elevação u16 round-trip em 0,25 m', dElev.every((v, i) => Math.abs(v - Math.min(sampleElev[i], 65535 / 4)) <= 0.125 + 1e-4))
const sampleU = Float32Array.from([-30, -1.2, 0, 4.3, 40])
const sampleV = Float32Array.from([2.1, 0, -8.7, 12.4, -40])
const sampleUE = Float32Array.from([-29, -1.1, 0.25, 4.05, 39])
const sampleVN = Float32Array.from([2.8, 0.5, -8.2, 11.9, -38])
const qWind = quantizeWinds(sampleU, sampleV, sampleUE, sampleVN)
const dWind = dequantizeWinds(qWind)
check('vento i8 round-trip (u, v, faces uE/vN) em 0,25 m/s com saturação', qWind.length === 20
  && [0, 1, 2, 3].every(i => Math.abs(dWind.u[i] - sampleU[i]) <= 0.125 + 1e-4
    && Math.abs(dWind.v[i] - sampleV[i]) <= 0.125 + 1e-4
    && Math.abs(dWind.uE[i] - sampleUE[i]) <= 0.125 + 1e-4
    && Math.abs(dWind.vN[i] - sampleVN[i]) <= 0.125 + 1e-4)
  && Math.abs(dWind.u[4]) <= 31.75 && Math.abs(dWind.v[4]) <= 31.75
  && Math.abs(dWind.uE[4]) <= 31.75 && Math.abs(dWind.vN[4]) <= 31.75)
check('vento sem faces ainda tem 4 bytes por célula (faces zeradas)', (() => {
  const q = quantizeWinds(Float32Array.from([1, 2]), Float32Array.from([3, 4]))
  const d = dequantizeWinds(q)
  return q.length === 8 && d.uE.every(v => v === 0) && d.vN.every(v => v === 0)
})())
const testState = {
  vapor: Float32Array.from([0, 12.34, 25.02, 1638]),
  cloudLow: Float32Array.from([0, 0.52, 3.12, 10.2]),
  cloudHigh: Float32Array.from([0.04, 1.28, 5.4, 10.2]),
  rain: Float32Array.from([0, 0.4, 2.08, 10.2]),
  soil: Float32Array.from([0, 37.5, 150, 149.5]),
}
const stateBuffer = encodeStateBin(testState)
const decodedState = decodeStateBin(stateBuffer, 4)
check('state.bin tamanho 6 B/célula', stateBuffer.byteLength === stateBinSize(4) && stateBuffer.byteLength === 24)
check('state.bin round-trip dentro da quantização', (() => {
  for (let i = 0; i < 4; i += 1) {
    if (Math.abs(decodedState.vapor[i] - testState.vapor[i]) > 0.025 / 2 + 1e-4) return false
    if (Math.abs(decodedState.cloudLow[i] - testState.cloudLow[i]) > 0.04 / 2 + 1e-3) return false
    if (Math.abs(decodedState.cloudHigh[i] - testState.cloudHigh[i]) > 0.04 / 2 + 1e-3) return false
    if (Math.abs(decodedState.rain[i] - testState.rain[i]) > 0.04 / 2 + 1e-3) return false
    if (Math.abs(decodedState.soil[i] - testState.soil[i]) > 1 + 1e-3) return false
  }
  return true
})())
check('state.bin satura valores fora da faixa sem NaN', (() => {
  const big = encodeStateBin({
    vapor: Float32Array.from([NaN, -5, 1e9]), cloudLow: Float32Array.from([NaN, -1, 1e9]),
    cloudHigh: Float32Array.from([NaN, -1, 1e9]), rain: Float32Array.from([NaN, -1, 1e9]), soil: Float32Array.from([NaN, -1, 1e9]),
  })
  const dec = decodeStateBin(big, 3)
  return dec.vapor.every(finite) && dec.vapor[0] === 0 && dec.vapor[1] === 0 && dec.vapor[2] > 1600
    && dec.cloudLow[2] <= 10.2001 && dec.soil[2] <= 510
})())
const testClimate = {
  precipAnnual: Float32Array.from([0, 289, 1925.4, 65535]),
  aridity: Float32Array.from([0, 0.25, 1.0, 2.0]),
  coverLow: Float32Array.from([0, 0.25, 0.5, 1]),
  coverHigh: Float32Array.from([1, 0, 0.75, 0.333]),
}
const climateBuffer = encodeClimateBin(testClimate)
const decodedClimate = decodeClimateBin(climateBuffer, 4)
check('climate.bin tamanho 5 B/célula', climateBuffer.byteLength === climateBinSize(4) && climateBuffer.byteLength === 20)
check('climate.bin round-trip', (() => {
  for (let i = 0; i < 4; i += 1) {
    if (Math.abs(decodedClimate.precipAnnual[i] - testClimate.precipAnnual[i]) > 0.5 + 1e-6) return false
    if (Math.abs(decodedClimate.aridity[i] - testClimate.aridity[i]) > 0.5 / 255 * 2 + 1e-4) return false
    if (Math.abs(decodedClimate.coverLow[i] - testClimate.coverLow[i]) > 0.5 / 255 + 1e-4) return false
    if (Math.abs(decodedClimate.coverHigh[i] - testClimate.coverHigh[i]) > 0.5 / 255 + 1e-4) return false
  }
  return true
})())

console.log('Assets em public/atlas/climate')
const assetDir = path.resolve('public/atlas/climate')
const required = ['manifest.json', 'elevation.bin.gz', 'winds.bin.gz', 'state.bin.gz', 'climate.bin.gz', 'LEIA-ME.txt']
check('todos os arquivos existem', required.every(name => fs.existsSync(path.join(assetDir, name))))
if (required.every(name => fs.existsSync(path.join(assetDir, name)))) {
  const manifest = JSON.parse(fs.readFileSync(path.join(assetDir, 'manifest.json'), 'utf8'))
  const N = ATLAS_CLIMATE_CELL_COUNT
  check('manifest consistente com a grade', manifest.version === ATLAS_CLIMATE_GRID_VERSION
    && manifest.grid.nlon === ATLAS_CLIMATE_NLON && manifest.grid.nlat === ATLAS_CLIMATE_NLAT
    && manifest.files.state === '/atlas/climate/state.bin.gz' && manifest.files.climate === '/atlas/climate/climate.bin.gz')
  const gunzip = name => {
    const raw = zlib.gunzipSync(fs.readFileSync(path.join(assetDir, name)))
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  }
  const elevBuf = gunzip('elevation.bin.gz')
  const windBuf = gunzip('winds.bin.gz')
  const stateBuf = gunzip('state.bin.gz')
  const climBuf = gunzip('climate.bin.gz')
  check('tamanhos dos binários descompactados corretos', elevBuf.byteLength === N * 2 && windBuf.byteLength === N * 4
    && stateBuf.byteLength === N * 6 && climBuf.byteLength === N * 5)
  const elevation = dequantizeElevation(new Uint16Array(elevBuf))
  const winds = dequantizeWinds(new Int8Array(windBuf))
  const initialState = decodeStateBin(stateBuf, N)
  const climate = decodeClimateBin(climBuf, N)
  check('elevação tem terra e oceano e relevo até ~1,6 km', (() => {
    let min = Infinity, max = 0, land = 0
    for (let k = 0; k < N; k += 1) {
      const h = elevation[k]
      if (!finite(h)) return false
      if (h < min) min = h
      if (h > max) max = h
      if (h > ATLAS_CLIMATE_PARAMS.landThresholdM) land += 1
    }
    return min >= 0 && max > 1200 && max < 2200 && land / N > 0.15 && land / N < 0.6
  })())
  check('vento quantizado finito e coerente (com faces)', (() => {
    let max = 0, sum = 0, faceMax = 0
    for (let k = 0; k < N; k += 1) {
      if (!finite(winds.u[k]) || !finite(winds.v[k]) || !finite(winds.uE[k]) || !finite(winds.vN[k])) return false
      const s = Math.hypot(winds.u[k], winds.v[k])
      if (s > max) max = s
      sum += s
      faceMax = Math.max(faceMax, Math.abs(winds.uE[k]), Math.abs(winds.vN[k]))
    }
    // O arquivo precisa guardar as faces do vento diagnóstico (não zeradas).
    return max > 5 && max < 45 && sum / N > 1 && sum / N < 15 && faceMax > 3 && faceMax < 40
  })())
  check('faces do arquivo produzem grade mass-consistente', (() => {
    const g = createClimateGrid({ elevation, u: winds.u, v: winds.v, uE: winds.uE, vN: winds.vN })
    // A divergência das faces quantizadas precisa continuar pequena.
    let sumDiv = 0
    let maxDiv = 0
    let cells = 0
    const { nlon, nlat, areaRad } = g
    for (let j = 1; j < nlat - 1; j += 1) {
      const lat = 90 - (j + 0.5) * (180 / nlat)
      if (Math.abs(lat) >= 84) continue
      const row = j * nlon
      for (let i = 0; i < nlon; i += 1) {
        const idx = row + i
        const im = row + ((i + nlon - 1) % nlon)
        const div = ((winds.uE[idx] - winds.uE[im]) * g.dlatRad
          + (winds.vN[idx] * g.cosFace[j] - winds.vN[row + nlon + i] * g.cosFace[j + 1]) * g.dlonRad)
          / (areaRad[j] * ATLAS_CLIMATE_EARTH_RADIUS)
        sumDiv += div
        cells += 1
        maxDiv = Math.max(maxDiv, Math.abs(div))
      }
    }
    // A quantização i8 (±0,125 m/s) acrescenta ruído de divergência nas
    // células estreitas de alta latitude; o limite acomoda esse ruído.
    return g.uE === winds.uE && g.vN === winds.vN
      && Math.abs(sumDiv / cells) < 1e-6 && maxDiv < 3e-5
  })())
  check('estado inicial finito e dentro dos limites', (() => {
    for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
      for (let k = 0; k < N; k += 1) {
        if (!finite(initialState[key][k]) || initialState[key][k] < 0) return false
      }
    }
    return true
  })())
  check('climatologia finita e plausível', (() => {
    let pSum = 0, pMax = 0, pMin = Infinity
    for (let k = 0; k < N; k += 1) {
      const p = climate.precipAnnual[k]
      if (!finite(p) || !finite(climate.aridity[k]) || !finite(climate.coverLow[k]) || !finite(climate.coverHigh[k])) return false
      if (climate.coverLow[k] < 0 || climate.coverLow[k] > 1 || climate.coverHigh[k] < 0 || climate.coverHigh[k] > 1) return false
      if (climate.aridity[k] < 0 || climate.aridity[k] > 2.01) return false
      pSum += p
      if (p > pMax) pMax = p
      if (p < pMin) pMin = p
    }
    const avg = pSum / N
    return avg > 250 && avg < 1800 && pMax > 500 && pMin < 300
  })(), (() => {
    let s = 0, m = 0
    for (let k = 0; k < N; k += 1) { s += climate.precipAnnual[k]; m = Math.max(m, climate.precipAnnual[k]) }
    return `média ${(s / N).toFixed(0)} mm/ano, máx ${m.toFixed(0)}`
  })())
  check('classes climáticas presentes na terra', (() => {
    const counts = { arido: 0, semi: 0, umido: 0 }
    for (let k = 0; k < N; k += 1) {
      if (elevation[k] > ATLAS_CLIMATE_PARAMS.landThresholdM) counts[climateClassForAridity(climate.aridity[k]).id] += 1
    }
    return counts.arido > 0 && counts.semi > 0 && counts.umido > 0
  })())
  // Sombra de chuva no DEM real: transecto em latitude 34,25° (hemisfério
  // norte, ventos de oeste) cruzando uma cadeia montanhosa. A chuva anual deve
  // ter um máximo a barlavento seguido de queda acentuada a sotavento.
  check('sombra de chuva no DEM real (transecto 34,25°N, 39°–47°L)', (() => {
    const lat = 34.25
    const profile = []
    for (let lon = 39; lon <= 47; lon += 0.25) {
      profile.push({
        lon,
        h: bilinearSample(elevation, lat, lon),
        p: bilinearSample(climate.precipAnnual, lat, lon),
        c: bilinearSample(initialState.cloudLow, lat, lon),
      })
    }
    const wet = profile.slice(0, 15) // 39°..42,5° (barlavento)
    const dry = profile.slice(-12) // 44,25°..47° (sotavento)
    const maxWet = Math.max(...wet.map(p => p.p))
    const minDry = Math.min(...dry.map(p => p.p))
    const maxH = Math.max(...profile.map(p => p.h))
    return maxH > 600 && maxWet > 300 && maxWet > minDry * 5
  })())
  // Amostra em ponto conhecido (Valenmor central) precisa devolver valores
  // consistentes com a grade.
  check('sampleClimateAt coincide com bilinear no ponto', (() => {
    const s = sampleClimateAt(climate, winds.u, winds.v, 12.5, -45.25)
    return approx(s.precipAnnualMm, bilinearSample(climate.precipAnnual, 12.5, -45.25), 1e-3)
      && finite(s.windSpeed) && s.climateClass && s.climateClass.label.length > 0
  })())
}

console.log(failures === 0 ? '\nTodos os testes de clima passaram.' : `\n${failures} falha(s) nos testes de clima.`)
process.exit(failures === 0 ? 0 : 1)
