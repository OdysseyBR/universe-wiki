// ─── Clima e atmosfera do Atlas (módulo PURO) ───────────────────────────────
// Simulação física reduzida 2.5D (coluna vertical por célula) sobre uma grade
// equirretangular global de 720×360 (passo de 0,5°), com longitude periódica.
// NÃO é um GCM 3D: o vento é diagnóstico (climatológico + ajuste de massa pelo
// relevo), e a umidade/nebulosidade evoluem em duas camadas (baixa e alta) com
// microfísica de Kessler, levantamento orográfico, convecção rasa, virga e
// balde de solo. A mesma função `stepClimate` roda no spin-up offline
// (scripts/prepare-atlas-climate.mjs) e no Web Worker do navegador.
//
// Sem React, DOM, APIs do Node ou dependências externas. As unidades são
// explícitas nos nomes: vento em m/s, água em mm (kg/m² de coluna), tempo em s.

export const ATLAS_CLIMATE_NLON = 720
export const ATLAS_CLIMATE_NLAT = 360
export const ATLAS_CLIMATE_DLON = 360 / ATLAS_CLIMATE_NLON // 0,5°
export const ATLAS_CLIMATE_DLAT = 180 / ATLAS_CLIMATE_NLAT // 0,5°
export const ATLAS_CLIMATE_CELL_COUNT = ATLAS_CLIMATE_NLON * ATLAS_CLIMATE_NLAT
export const ATLAS_CLIMATE_EARTH_RADIUS = 6371008.8 // m (mesmo raio do MapLibre)
export const ATLAS_CLIMATE_GRID_VERSION = 3

const DEG = Math.PI / 180
const DLON_RAD = ATLAS_CLIMATE_DLON * DEG
const DLAT_RAD = ATLAS_CLIMATE_DLAT * DEG
const INV_R = 1 / ATLAS_CLIMATE_EARTH_RADIUS
const SECONDS_PER_DAY = 86400
const SECONDS_PER_YEAR = 365 * SECONDS_PER_DAY

// ─── Parâmetros físicos e de calibração ─────────────────────────────────────
// Todos os números ficam aqui para o spin-up, o runtime e os testes usarem a
// mesma calibração. O modelo é reduzido: estes parâmetros são parametrizações
// explícitas, não constantes fundamentais.
export const ATLAS_CLIMATE_PARAMS = Object.freeze({
  gridVersion: ATLAS_CLIMATE_GRID_VERSION,
  cfl: 0.8,
  maxSubsteps: 96,

  // Perfil térmico (K): temperatura ao nível do mar cai dos trópicos ao polo.
  seaLevelTempK: 300.5,
  poleTempDropK: 46,
  lapseRateKPerKm: 6.5,
  // Contraste térmico terra/oceano: zero de propósito. Um degrau abrupto no
  // litoral fazia a primeira célula de terra condensar toda a umidade do ar
  // marítimo (chuva > 15.000 mm/ano em uma faixa de 1 célula). A temperatura
  // depende só da latitude e da elevação, de forma contínua.
  landTempOffsetK: 0,

  // Umidade: coluna saturada (mm) em função da temperatura (Clausius-Clapeyron
  // suavizada) e limites de segurança.
  satRefMm: 46,
  satRefTempK: 288,
  satExp: 0.057,
  satMinMm: 3.5,
  satMaxMm: 92,
  condensationTau: 900, // s: ajuste de supersaturação

  // Levantamento orográfico e subsidiência a sotavento.
  orographicDepthM: 2600, // coluna de ar levantada até condensar
  orographicEfficiency: 1.0,
  orographicMoistureFloor: 0.46, // fração de qsat necessária para condensar
  descentDissipation: 3200, // m de descida para evaporar nuvem baixa
  minSlopeCos: 0.05,

  // Evaporação da nuvem baixa em ar subsaturado (mistura com ar seco): é o
  // que limpa o céu nos desertos e faz a nuvem se concentrar onde o ar sobe.
  lowEvapRate: 1 / 5400, // 1/s (escala ~1,5 h com ar bem seco)
  lowEvapRhThreshold: 0.92, // abaixo desta fração de qsat a nuvem evapora

  // Convecção rasa / alta (ITCZ e águas quentes).
  convectionRate: 1.7e-5, // 1/s no pico da faixa convergente
  convectionMoistureFloor: 0.34,
  itczLat: 5.5,
  itczWidth: 11.5,

  // Microfísica de Kessler (baixa: água líquida; alta: gelo/água super-resfriada).
  autoLowRate: 1.6e-4, // 1/s acima do limiar
  autoLowThresholdMm: 0.42,
  accretionRate: 2.2e-4, // 1/(mm·s)
  autoHighRate: 2.6e-5,
  autoHighThresholdMm: 0.55,
  rainFallTau: 780, // s: tempo de queda/remoção da coluna de chuva
  virgaRate: 1.0 / 1500, // 1/s de evaporação da chuva em ar seco
  virgaDryRatio: 0.72, // abaixo desta fração de qsat a virga é forte

  // Evaporação e solo (balde de capacidade finita).
  evapOceanBase: 3.4 / SECONDS_PER_DAY, // mm/s (equivale a ~3,4 mm/dia no mínimo)
  evapLandBase: 2.8 / SECONDS_PER_DAY, // mm/s com solo cheio
  evapWindScale: 8.5, // m/s de referência
  evapTempScale: 0.052,
  soilCapacityMm: 150,
  soilInitialFraction: 0.55,
  landThresholdM: 0.5,

  // Cobertura diagnosticada para climatologia e visualização.
  lowCoverScaleMm: 0.9,
  highCoverScaleMm: 0.85,
  // Quantização: nuvens acima deste valor saturam no u8 (10,2 mm).
})

// ─── Grade e coordenadas ────────────────────────────────────────────────────
// Linha 0 = norte (lat +89,75°), última linha = sul; coluna 0 = -179,75°.

export function normalizeLongitude(lon) {
  const value = Number(lon)
  if (!Number.isFinite(value)) return 0
  return ((((value + 180) % 360) + 360) % 360) - 180
}

export function cellLat(j) {
  return 90 - (j + 0.5) * ATLAS_CLIMATE_DLAT
}

export function cellLon(i) {
  return -180 + (i + 0.5) * ATLAS_CLIMATE_DLON
}

export function cellIndex(lat, lon) {
  const la = Math.max(-90, Math.min(90, Number(lat) || 0))
  const lo = normalizeLongitude(Number(lon) || 0)
  let j = Math.floor((90 - la) / ATLAS_CLIMATE_DLAT)
  let i = Math.floor((lo + 180) / ATLAS_CLIMATE_DLON)
  if (j < 0) j = 0
  if (j >= ATLAS_CLIMATE_NLAT) j = ATLAS_CLIMATE_NLAT - 1
  if (i < 0) i = 0
  if (i >= ATLAS_CLIMATE_NLON) i = ATLAS_CLIMATE_NLON - 1
  return j * ATLAS_CLIMATE_NLON + i
}

export function cellCenter(index) {
  const j = Math.floor(index / ATLAS_CLIMATE_NLON)
  const i = index - j * ATLAS_CLIMATE_NLON
  return { i, j, lat: cellLat(j), lon: cellLon(i) }
}

// Amostragem bilinear com longitude periódica e latitude limitada.
export function bilinearSample(field, lat, lon) {
  const la = Math.max(-90, Math.min(90, Number(lat) || 0))
  const lo = normalizeLongitude(Number(lon) || 0)
  const gy = Math.max(0, Math.min(ATLAS_CLIMATE_NLAT - 1, (90 - la) / ATLAS_CLIMATE_DLAT - 0.5))
  let gx = ((lo + 180) / ATLAS_CLIMATE_DLON - 0.5) % ATLAS_CLIMATE_NLON
  if (gx < 0) gx += ATLAS_CLIMATE_NLON
  const x0 = Math.floor(gx)
  const fx = gx - x0
  const x1 = (x0 + 1) % ATLAS_CLIMATE_NLON
  const y0 = Math.floor(gy)
  const fy = gy - y0
  const y1 = Math.min(ATLAS_CLIMATE_NLAT - 1, y0 + 1)
  const row0 = y0 * ATLAS_CLIMATE_NLON
  const row1 = y1 * ATLAS_CLIMATE_NLON
  const a = field[row0 + x0] * (1 - fx) + field[row0 + x1] * fx
  const b = field[row1 + x0] * (1 - fx) + field[row1 + x1] * fx
  return a * (1 - fy) + b * fy
}

export function bilinearSamplePair(uField, vField, lat, lon) {
  let u = 0
  let v = 0
  const la = Math.max(-90, Math.min(90, Number(lat) || 0))
  const lo = normalizeLongitude(Number(lon) || 0)
  const gy = Math.max(0, Math.min(ATLAS_CLIMATE_NLAT - 1, (90 - la) / ATLAS_CLIMATE_DLAT - 0.5))
  let gx = ((lo + 180) / ATLAS_CLIMATE_DLON - 0.5) % ATLAS_CLIMATE_NLON
  if (gx < 0) gx += ATLAS_CLIMATE_NLON
  const x0 = Math.floor(gx)
  const fx = gx - x0
  const x1 = (x0 + 1) % ATLAS_CLIMATE_NLON
  const y0 = Math.floor(gy)
  const fy = gy - y0
  const y1 = Math.min(ATLAS_CLIMATE_NLAT - 1, y0 + 1)
  const r0 = y0 * ATLAS_CLIMATE_NLON
  const r1 = y1 * ATLAS_CLIMATE_NLON
  const sample = field => {
    const a = field[r0 + x0] * (1 - fx) + field[r0 + x1] * fx
    const b = field[r1 + x0] * (1 - fx) + field[r1 + x1] * fx
    return a * (1 - fy) + b * fy
  }
  u = sample(uField)
  v = sample(vField)
  return { u, v }
}

// ─── Termodinâmica e classificação climática ────────────────────────────────

export function seaLevelTemperatureK(latDeg) {
  const lat = Math.max(-90, Math.min(90, Number(latDeg) || 0)) * DEG
  return ATLAS_CLIMATE_PARAMS.seaLevelTempK - ATLAS_CLIMATE_PARAMS.poleTempDropK * Math.sin(lat) ** 2
}

export function surfaceTemperatureK(latDeg, elevationM) {
  const elevKm = Math.max(0, Number(elevationM) || 0) / 1000
  return seaLevelTemperatureK(latDeg) - ATLAS_CLIMATE_PARAMS.lapseRateKPerKm * elevKm
}

export function saturationColumnMm(tempK) {
  const p = ATLAS_CLIMATE_PARAMS
  const raw = p.satRefMm * Math.exp(p.satExp * ((Number(tempK) || 288) - p.satRefTempK))
  return Math.max(p.satMinMm, Math.min(p.satMaxMm, raw))
}

// Evapotranspiração potencial anual (mm/ano), proxy simples de radiação e
// temperatura: alta nos trópicos, baixa nas latitudes frias e nas montanhas.
export function potentialEvapAnnualMm(tempK) {
  const p = ATLAS_CLIMATE_PARAMS
  const tc = (Number(tempK) || 273.15) - 273.15
  return 1650 * Math.max(0.16, Math.min(1.25, (tc + 10) / 38))
}

export const ATLAS_CLIMATE_CLASSES = Object.freeze({
  arid: Object.freeze({ id: 'arido', label: 'Árido', color: '#d98a4a' }),
  semi: Object.freeze({ id: 'semi', label: 'Semiárido', color: '#d7c56a' }),
  humid: Object.freeze({ id: 'umido', label: 'Úmido', color: '#4fb3c9' }),
})

export const ATLAS_CLIMATE_ARIDITY_THRESHOLDS = Object.freeze({ arid: 0.25, semi: 0.6 })
export const ATLAS_CLIMATE_ARIDITY_BYTE_SCALE = 2.0 // índice 1,0 = 2,0 (u8 = 255)

export function climateClassForAridity(aridityIndex) {
  const value = Number.isFinite(aridityIndex) ? aridityIndex : 0
  if (value < ATLAS_CLIMATE_ARIDITY_THRESHOLDS.arid) return ATLAS_CLIMATE_CLASSES.arid
  if (value < ATLAS_CLIMATE_ARIDITY_THRESHOLDS.semi) return ATLAS_CLIMATE_CLASSES.semi
  return ATLAS_CLIMATE_CLASSES.humid
}

export function cloudCoverFraction(cloudMm, scaleMm) {
  const value = Math.max(0, Number(cloudMm) || 0)
  return 1 - Math.exp(-value / Math.max(0.01, Number(scaleMm) || 0.9))
}

// ─── Vento climatológico + ajuste diagnóstico pelo relevo ───────────────────

// Vento zonal/meridional climatológico (m/s) por latitude: alísios de leste
// nos trópicos, oeste nas médias latitudes, easterlies polares e convergência
// suave para a ZCIT. É o vento de fundo antes do ajuste pelo relevo.
export function climatologicalWind(latDeg) {
  const lat = Math.max(-88.4, Math.min(88.4, Number(latDeg) || 0))
  const absLat = Math.abs(lat)
  const trade = -8.2 * Math.exp(-(((absLat - 15) / 14) ** 2))
  const westerlies = 11.5 * Math.exp(-(((absLat - 47) / 17) ** 2))
  const polar = -4.2 * Math.exp(-(((absLat - 75) / 10) ** 2))
  // Acalma suavemente perto dos polos (onde a grade fica estreita).
  const tPole = Math.max(0, Math.min(1, (absLat - 79) / 10))
  const taper = 1 - tPole * tPole * (3 - 2 * tPole)
  const u = (trade + westerlies + polar) * taper
  // Convergência para a ZCIT (deslocada ~5,5° ao norte): vento em direção à faixa.
  const itcz = ATLAS_CLIMATE_PARAMS.itczLat
  const converge = -2.3 * Math.exp(-(((lat - itcz) / 13) ** 2)) * Math.sign(lat - itcz)
  // Células de Ferrel/Hadley: leve componente para o polo nas médias latitudes.
  const v = (converge + 0.9 * Math.exp(-(((absLat - 42) / 16) ** 2)) * Math.sign(lat)) * taper
  return { u, v }
}

// Fator de exposição ao vento: topos e cristas ficam mais expostos, vales e
// planícies ficam livres; o vento não é anulado sobre o relevo para preservar
// o levantamento orográfico (w = v·∇H).
export function terrainExposure(elevationM) {
  const h = Math.max(0, Number(elevationM) || 0)
  return 1 - 0.32 * Math.min(1, h / 1500)
}

function emptyWindArrays(nlon, nlat) {
  return {
    nlon,
    nlat,
    uE: new Float32Array(nlon * nlat),
    vN: new Float32Array(nlon * nlat),
    cosLat: new Float32Array(nlat),
    cosFace: new Float32Array(nlat),
    areaRad: new Float32Array(nlat),
    sinDiff: new Float32Array(nlat),
  }
}

// Converte vento nos centros das células para fluxos nas faces (m/s).
function buildFacesFromCenters(u, v, nlon, nlat) {
  const faces = emptyWindArrays(nlon, nlat)
  const { uE, vN, cosLat, cosFace, areaRad, sinDiff } = faces
  for (let j = 0; j < nlat; j += 1) {
    const lat = 90 - (j + 0.5) * (180 / nlat)
    const latN = lat + (180 / nlat) / 2
    const latS = lat - (180 / nlat) / 2
    // Sem piso artificial: o comprimento real das faces encolhe junto com a
    // área das células polares (o vento já é acalmado perto dos polos).
    cosLat[j] = Math.max(1e-4, Math.cos(lat * DEG))
    cosFace[j] = Math.max(1e-4, Math.cos(Math.max(-90, Math.min(90, j === 0 ? lat : lat + (180 / nlat) / 2)) * DEG))
    const sN = Math.sin(Math.max(-90, Math.min(90, latN)) * DEG)
    const sS = Math.sin(Math.max(-90, Math.min(90, latS)) * DEG)
    sinDiff[j] = sN - sS
    areaRad[j] = sinDiff[j] * (2 * Math.PI / nlon)
  }
  // Face leste entre (i, j) e (i+1, j).
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    for (let i = 0; i < nlon; i += 1) {
      const next = row + ((i + 1) % nlon)
      uE[row + i] = 0.5 * (u[row + i] + u[next])
    }
  }
  // Face norte da linha j (entre j-1 e j); j=0 é o polo norte (fluxo zero).
  for (let j = 1; j < nlat; j += 1) {
    const row = j * nlon
    const prev = (j - 1) * nlon
    const latFace = 90 - j * (180 / nlat)
    cosFace[j] = Math.max(1e-4, Math.cos(latFace * DEG))
    for (let i = 0; i < nlon; i += 1) {
      vN[row + i] = 0.5 * (v[prev + i] + v[row + i])
    }
  }
  for (let i = 0; i < nlon; i += 1) vN[i] = 0 // polo norte sem fluxo
  // As duas linhas junto ao polo ficam sem fluxo meridional para não criar
  // células de largura quase nula; o taper do vento já as acalma.
  const lastRow = (nlat - 1) * nlon
  for (let i = 0; i < nlon; i += 1) vN[lastRow + i] = 0
  return faces
}

// Projeta o vento bruto (climatológico × exposição ao relevo) em um campo
// livre de divergência (modelo diagnóstico mass-consistente), por relaxação
// de Gauss-Seidel em um potencial φ: u = u_bruto - ∇φ. A divergência numérica
// resultante é muito menor que a do vento bruto; a conservação de massa é
// verificada em scripts/test-climate.mjs.
export function buildClimateWinds(elevation, { iterations = 90, nlon = ATLAS_CLIMATE_NLON, nlat = ATLAS_CLIMATE_NLAT } = {}) {
  const n = nlon * nlat
  const rawU = new Float32Array(n)
  const rawV = new Float32Array(n)
  for (let j = 0; j < nlat; j += 1) {
    const lat = 90 - (j + 0.5) * (180 / nlat)
    const base = climatologicalWind(lat)
    const row = j * nlon
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const exposure = terrainExposure(elevation[idx])
      rawU[idx] = base.u * exposure
      rawV[idx] = base.v * exposure
    }
  }
  const faces = buildFacesFromCenters(rawU, rawV, nlon, nlat)
  const { uE, vN, cosFace, areaRad } = faces
  const dlon = (2 * Math.PI) / nlon
  const dlat = Math.PI / nlat
  const potential = new Float32Array(n)
  const cosLat = new Float32Array(nlat)
  for (let j = 0; j < nlat; j += 1) {
    cosLat[j] = Math.max(1e-3, Math.cos((90 - (j + 0.5) * (180 / nlat)) * DEG))
  }

  // Gauss-Seidel com sobre-relaxação (SOR): atualiza φ no lugar, usando os
  // vizinhos já visitados. ω < 2 mantém a convergência do Poisson.
  const omega = 1.72
  for (let iter = 0; iter < iterations; iter += 1) {
    for (let j = 0; j < nlat; j += 1) {
      const row = j * nlon
      const cosC = cosLat[j]
      const A = dlat / (cosC * dlon)
      const north = j > 0 ? cosFace[j] * dlon / dlat : 0
      const south = j < nlat - 1 ? cosFace[j + 1] * dlon / dlat : 0
      const diag = 2 * A + north + south
      for (let i = 0; i < nlon; i += 1) {
        const idx = row + i
        const ip = row + ((i + 1) % nlon)
        const im = row + ((i + nlon - 1) % nlon)
        // Divergência bruta (sem o fator 1/R): fluxo líquido saindo da célula.
        const divRaw = (uE[idx] - uE[im]) * dlat
          + ((j > 0 ? vN[idx] * cosFace[j] : 0) - (j < nlat - 1 ? vN[row + nlon + i] * cosFace[j + 1] : 0)) * dlon
        let sum = A * (potential[ip] + potential[im])
        if (j > 0) sum += north * potential[(j - 1) * nlon + i]
        if (j < nlat - 1) sum += south * potential[(j + 1) * nlon + i]
        const target = (sum - divRaw) / diag
        potential[idx] += omega * (target - potential[idx])
      }
    }
  }

  // Corrige as faces diretamente pelo gradiente do potencial, preservando a
  // relação discreta de fluxo (a divergência fica da ordem do resíduo do SOR,
  // sem o erro extra de reconstruir faces a partir dos centros).
  const uEFinal = new Float32Array(n)
  const vNFinal = new Float32Array(n)
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    const cosC = cosLat[j]
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const ip = row + ((i + 1) % nlon)
      uEFinal[idx] = uE[idx] - (potential[ip] - potential[idx]) / (cosC * dlon)
    }
  }
  for (let j = 1; j < nlat; j += 1) {
    const row = j * nlon
    const prev = (j - 1) * nlon
    for (let i = 0; i < nlon; i += 1) {
      vNFinal[row + i] = vN[row + i] - (potential[prev + i] - potential[row + i]) / dlat
    }
  }
  const u = new Float32Array(n)
  const v = new Float32Array(n)
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const im = row + ((i + nlon - 1) % nlon)
      u[idx] = 0.5 * (uEFinal[im] + uEFinal[idx])
      const vNorth = j > 0 ? vNFinal[idx] : 0
      const vSouth = j < nlat - 1 ? vNFinal[row + nlon + i] : 0
      v[idx] = 0.5 * (vNorth + vSouth)
    }
  }
  return { u, v, uE: uEFinal, vN: vNFinal }
}

// ─── Grade física pré-computada ──────────────────────────────────────────────

export function createClimateGrid({
  elevation,
  u = null,
  v = null,
  uE: suppliedUE = null,
  vN: suppliedVN = null,
  nlon = ATLAS_CLIMATE_NLON,
  nlat = ATLAS_CLIMATE_NLAT,
} = {}) {
  const n = nlon * nlat
  if (!elevation || elevation.length !== n) {
    throw new Error(`createClimateGrid: elevação deve ter ${n} células.`)
  }
  const elev = elevation instanceof Float32Array ? elevation : Float32Array.from(elevation)
  let windU = u
  let windV = v
  let windUE = suppliedUE
  let windVN = suppliedVN
  if (!windU || !windV) {
    const winds = buildClimateWinds(elev, { nlon, nlat })
    windU = winds.u
    windV = winds.v
    windUE = winds.uE
    windVN = winds.vN
  }
  windU = windU instanceof Float32Array ? windU : Float32Array.from(windU)
  windV = windV instanceof Float32Array ? windV : Float32Array.from(windV)
  const faces = buildFacesFromCenters(windU, windV, nlon, nlat)
  // Faces fornecidas (ex.: as do arquivo de vento mass-consistente) são
  // usadas sem reconstrução; a identidade dos arrays é preservada quando já
  // são Float32Array. Só a geometria (cosFace, área etc.) vem de buildFaces.
  if (windUE && windVN) {
    const faceU = windUE instanceof Float32Array ? windUE : Float32Array.from(windUE)
    const faceV = windVN instanceof Float32Array ? windVN : Float32Array.from(windVN)
    if (faceU.length !== n || faceV.length !== n) {
      throw new Error(`createClimateGrid: faces uE/vN devem ter ${n} células.`)
    }
    faces.uE = faceU
    faces.vN = faceV
  }
  const dlonRad = (2 * Math.PI) / nlon
  const dlatRad = Math.PI / nlat
  const latDeg = new Float32Array(nlat)
  const tempK = new Float32Array(n)
  const qsat = new Float32Array(n)
  const pet = new Float32Array(n)
  const land = new Uint8Array(n)
  const gradX = new Float32Array(n)
  const gradY = new Float32Array(n)
  const lift = new Float32Array(n)
  const descent = new Float32Array(n)
  const convBand = new Float32Array(n)
  const evapOceanRate = new Float32Array(n)
  const evapLandRate = new Float32Array(n)
  const p = ATLAS_CLIMATE_PARAMS

  for (let j = 0; j < nlat; j += 1) {
    const lat = 90 - (j + 0.5) * (180 / nlat)
    latDeg[j] = lat
    const cosC = Math.max(p.minSlopeCos, Math.cos(lat * DEG))
    const row = j * nlon
    const northRow = Math.max(0, j - 1) * nlon
    const southRow = Math.min(nlat - 1, j + 1) * nlon
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const h = Math.max(0, elev[idx])
      const tBase = seaLevelTemperatureK(lat) - p.lapseRateKPerKm * (h / 1000)
      const isLand = h > p.landThresholdM
      const t = tBase + (isLand ? p.landTempOffsetK : 0)
      tempK[idx] = t
      qsat[idx] = saturationColumnMm(t)
      pet[idx] = potentialEvapAnnualMm(tBase)
      land[idx] = isLand ? 1 : 0
      const west = row + ((i + nlon - 1) % nlon)
      const east = row + ((i + 1) % nlon)
      const gx = (elev[east] - elev[west]) / (2 * cosC * dlonRad * ATLAS_CLIMATE_EARTH_RADIUS)
      const gy = (elev[northRow + i] - elev[southRow + i]) / (2 * dlatRad * ATLAS_CLIMATE_EARTH_RADIUS)
      gradX[idx] = gx
      gradY[idx] = gy
      const orog = windU[idx] * gx + windV[idx] * gy // m/s (para cima positivo)
      lift[idx] = Math.max(0, orog)
      descent[idx] = Math.max(0, -orog)
      // A ZCIT serpenteia em longitude (onda estacionária suave): evita um
      // anel perfeitamente reto de nuvens altas em volta do globo.
      const lonRad = (i + 0.5) * dlonRad
      const itczCenter = p.itczLat + 3.4 * Math.sin(lonRad * 2 + 0.55) + 1.6 * Math.sin(lonRad * 3 - 1.1)
      const band = Math.exp(-(((lat - itczCenter) / p.itczWidth) ** 2))
      const warm = Math.max(0, Math.min(1, (tBase - 262) / 34))
      convBand[idx] = band * warm * (0.45 + 0.55 * Math.exp(-h / 900))
      // Evaporação potencial já com vento e temperatura (constante no tempo).
      const wind = Math.hypot(windU[idx], windV[idx])
      const windFactor = Math.max(0.25, Math.min(1.9, 0.35 + 0.65 * wind / p.evapWindScale))
      const tempFactor = Math.max(0.25, Math.min(2.4, Math.exp(p.evapTempScale * (t - 288))))
      evapOceanRate[idx] = p.evapOceanBase * windFactor * tempFactor
      evapLandRate[idx] = p.evapLandBase * windFactor * tempFactor
    }
  }

  // Taxa máxima de saída para o CFL do esquema upwind (1/s).
  const { uE, vN, cosFace, areaRad, cosLat, sinDiff } = faces
  let maxRate = 1e-9
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    const area = Math.max(1e-6, areaRad[j])
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const im = row + ((i + nlon - 1) % nlon)
      const outE = (Math.abs(uE[idx]) + Math.abs(uE[im])) * dlatRad * INV_R
      let outN = 0
      if (j > 0) outN += Math.abs(vN[idx]) * cosFace[j] * dlonRad * INV_R
      if (j < nlat - 1) outN += Math.abs(vN[row + nlon + i]) * cosFace[j + 1] * dlonRad * INV_R
      const rate = (outE + outN) / area
      if (rate > maxRate) maxRate = rate
    }
  }

  return {
    nlon,
    nlat,
    count: n,
    elevation: elev,
    u: windU,
    v: windV,
    uE,
    vN,
    cosLat,
    cosFace,
    areaRad,
    sinDiff,
    latDeg,
    tempK,
    qsat,
    pet,
    land,
    gradX,
    gradY,
    lift,
    descent,
    convBand,
    evapOceanRate,
    evapLandRate,
    maxRate,
    cfl: p.cfl,
    dlonRad,
    dlatRad,
    landFraction: land.reduce((sum, value) => sum + value, 0) / n,
  }
}

// ─── Estado da simulação ─────────────────────────────────────────────────────

export function createClimateState(grid, initial = null) {
  const n = grid.count
  const p = ATLAS_CLIMATE_PARAMS
  const state = {
    vapor: new Float32Array(n),
    cloudLow: new Float32Array(n),
    cloudHigh: new Float32Array(n),
    rain: new Float32Array(n),
    soil: new Float32Array(n),
  }
  if (initial) {
    for (const key of ['vapor', 'cloudLow', 'cloudHigh', 'rain', 'soil']) {
      if (initial[key]) state[key].set(initial[key])
    }
    return state
  }
  for (let i = 0; i < n; i += 1) {
    const qs = grid.qsat[i]
    state.vapor[i] = qs * 0.62
    state.cloudLow[i] = qs * 0.08
    state.cloudHigh[i] = grid.convBand[i] * 1.1
    state.rain[i] = 0
    state.soil[i] = grid.land[i] ? p.soilCapacityMm * p.soilInitialFraction : 0
  }
  return state
}

export function cloneClimateState(state) {
  return {
    vapor: state.vapor.slice(),
    cloudLow: state.cloudLow.slice(),
    cloudHigh: state.cloudHigh.slice(),
    rain: state.rain.slice(),
    soil: state.soil.slice(),
  }
}

export function totalClimateWater(state, grid) {
  let total = 0
  const { nlat, nlon, areaRad } = grid
  for (let j = 0; j < nlat; j += 1) {
    const w = areaRad[j]
    const row = j * nlon
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      total += (state.vapor[idx] + state.cloudLow[idx] + state.cloudHigh[idx] + state.rain[idx] + state.soil[idx]) * w
    }
  }
  return total
}

// ─── Advecção conservativa (volumes finitos upwind) ─────────────────────────
// Atualiza `field` no lugar conservando Σ field · área da célula. Usa os
// fluxos nas faces (uE, vN) e CFL < 1. `delta` é um buffer de trabalho.
export function advectField(field, grid, dt, delta) {
  const { nlon, nlat, uE, vN, cosFace, areaRad, dlonRad, dlatRad } = grid
  const n = nlon * nlat
  delta.fill(0)
  // Faces leste: fluxo assinado q·u pela face; positivo sai de i e entra em i+1.
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const u = uE[idx] * INV_R
      if (u === 0) continue
      const next = row + ((i + 1) % nlon)
      const qUp = u >= 0 ? field[idx] : field[next]
      const flux = u * qUp * dlatRad
      delta[idx] -= flux
      delta[next] += flux
    }
  }
  // Faces norte (linha j é a face entre j-1 e j); positivo sai de j para j-1.
  for (let j = 1; j < nlat; j += 1) {
    const row = j * nlon
    const prev = (j - 1) * nlon
    const faceFactor = cosFace[j] * dlonRad
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const v = vN[idx] * INV_R
      if (v === 0) continue
      const qUp = v >= 0 ? field[idx] : field[prev + i]
      const flux = v * qUp * faceFactor
      delta[idx] -= flux
      delta[prev + i] += flux
    }
  }
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    const invAreaDt = dt / Math.max(1e-9, areaRad[j])
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      // `delta` guarda entrada − saída (ganho líquido de massa por rad²).
      const value = field[idx] + delta[idx] * invAreaDt
      field[idx] = value > 0 ? value : 0
    }
  }
  void n
}

// Adveca em conjunto vapor, nuvem baixa e nuvem alta (mesmos fluxos): uma
// única varredura de faces para os três escalares, mais rápida no spin-up e
// no worker. `scratch` contém três buffers de divergência de fluxo.
export function advectClimateFields(grid, state, dt, scratch) {
  const { nlon, nlat, uE, vN, cosFace, areaRad, dlonRad, dlatRad } = grid
  const dv = scratch.deltaVapor
  const dl = scratch.deltaLow
  const dh = scratch.deltaHigh
  const fv = state.vapor
  const fl = state.cloudLow
  const fh = state.cloudHigh
  dv.fill(0)
  dl.fill(0)
  dh.fill(0)
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    const last = row + nlon - 1
    for (let i = 0; i < nlon - 1; i += 1) {
      const idx = row + i
      const u = uE[idx] * INV_R
      if (u === 0) continue
      const next = idx + 1
      if (u > 0) {
        const f = u * dlatRad
        const qv = fv[idx] * f
        const ql = fl[idx] * f
        const qh = fh[idx] * f
        dv[idx] -= qv; dv[next] += qv
        dl[idx] -= ql; dl[next] += ql
        dh[idx] -= qh; dh[next] += qh
      } else {
        const f = u * dlatRad
        const qv = fv[next] * f
        const ql = fl[next] * f
        const qh = fh[next] * f
        dv[idx] -= qv; dv[next] += qv
        dl[idx] -= ql; dl[next] += ql
        dh[idx] -= qh; dh[next] += qh
      }
    }
    // Face que cruza o antimeridiano (última coluna → coluna 0).
    {
      const u = uE[last] * INV_R
      if (u !== 0) {
        const next = row
        const f = u * dlatRad
        if (u > 0) {
          const qv = fv[last] * f; dv[last] -= qv; dv[next] += qv
          const ql = fl[last] * f; dl[last] -= ql; dl[next] += ql
          const qh = fh[last] * f; dh[last] -= qh; dh[next] += qh
        } else {
          const qv = fv[next] * f; dv[last] -= qv; dv[next] += qv
          const ql = fl[next] * f; dl[last] -= ql; dl[next] += ql
          const qh = fh[next] * f; dh[last] -= qh; dh[next] += qh
        }
      }
    }
  }
  for (let j = 1; j < nlat; j += 1) {
    const row = j * nlon
    const prev = row - nlon
    const faceFactor = cosFace[j] * dlonRad
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      const v = vN[idx] * INV_R
      if (v === 0) continue
      const f = v * faceFactor
      if (v > 0) {
        const qv = fv[idx] * f; dv[idx] -= qv; dv[prev + i] += qv
        const ql = fl[idx] * f; dl[idx] -= ql; dl[prev + i] += ql
        const qh = fh[idx] * f; dh[idx] -= qh; dh[prev + i] += qh
      } else {
        const qv = fv[prev + i] * f; dv[idx] -= qv; dv[prev + i] += qv
        const ql = fl[prev + i] * f; dl[idx] -= ql; dl[prev + i] += ql
        const qh = fh[prev + i] * f; dh[idx] -= qh; dh[prev + i] += qh
      }
    }
  }
  for (let j = 0; j < nlat; j += 1) {
    const row = j * nlon
    const invAreaDt = dt / Math.max(1e-9, areaRad[j])
    for (let i = 0; i < nlon; i += 1) {
      const idx = row + i
      // `delta` é entrada − saída de massa; soma-se ao campo.
      const v = fv[idx] + dv[idx] * invAreaDt
      const l = fl[idx] + dl[idx] * invAreaDt
      const h = fh[idx] + dh[idx] * invAreaDt
      fv[idx] = v > 0 ? v : 0
      fl[idx] = l > 0 ? l : 0
      fh[idx] = h > 0 ? h : 0
    }
  }
}

// ─── Microfísica (Kessler) e precipitação ────────────────────────────────────
// Funções puras espelhadas no laço de `stepClimate`; servem de documentação
// executável e são testadas em scripts/test-climate.mjs.

export function kesslerUpdate(cloudLow, cloudHigh, rain, dt, params = ATLAS_CLIMATE_PARAMS) {
  if (!(dt > 0)) return { cloudLow, cloudHigh, rain }
  const autoLow = params.autoLowRate * Math.max(0, cloudLow - params.autoLowThresholdMm) * dt
  const accretion = params.accretionRate * cloudLow * rain * dt
  const lowToRain = Math.min(cloudLow, autoLow + accretion)
  const highToRain = Math.min(cloudHigh, params.autoHighRate * Math.max(0, cloudHigh - params.autoHighThresholdMm) * dt)
  return {
    cloudLow: cloudLow - lowToRain,
    cloudHigh: cloudHigh - highToRain,
    rain: rain + lowToRain + highToRain,
  }
}

// Queda da chuva até o solo e virga (evaporação abaixo da nuvem). Devolve o
// novo estado da coluna e quanto chegou ao solo (`groundRain`) e evaporou
// antes de cair (`virga`). Conserva rain + vapor + groundRain (a virga evapora
// e volta ao vapor; groundRain sai da coluna rumo ao solo).
export function rainSettling(rain, vapor, qsat, dt, params = ATLAS_CLIMATE_PARAMS) {
  if (!(dt > 0)) return { rain, vapor, groundRain: 0, virga: 0 }
  const dry = Math.max(0, Math.min(1, 1 - vapor / (params.virgaDryRatio * Math.max(0.1, qsat))))
  const evapFraction = Math.min(1, params.virgaRate * dry * dt)
  const virga = rain * evapFraction
  const rainAfterVirga = rain - virga
  const fallFraction = 1 - Math.exp(-dt / params.rainFallTau)
  const groundRain = rainAfterVirga * fallFraction
  return {
    rain: Math.max(0, rainAfterVirga - groundRain),
    vapor: vapor + virga,
    groundRain,
    virga,
  }
}

// ─── Passo principal ─────────────────────────────────────────────────────────

// Tabela de cobertura (1 - exp(-x)) para o acumulador do spin-up: evita
// milhões de Math.exp por passo sem perda visível de precisão.
const COVER_LUT_MAX_MM = 12
const COVER_LUT_SIZE = 512
const COVER_LUT_SCALE = COVER_LUT_SIZE / COVER_LUT_MAX_MM
function buildCoverLut(scaleMm) {
  const lut = new Float32Array(COVER_LUT_SIZE + 2)
  for (let i = 0; i <= COVER_LUT_SIZE + 1; i += 1) {
    const x = i / COVER_LUT_SCALE
    lut[i] = 1 - Math.exp(-x / scaleMm)
  }
  return lut
}
const LOW_COVER_LUT = buildCoverLut(ATLAS_CLIMATE_PARAMS.lowCoverScaleMm)
const HIGH_COVER_LUT = buildCoverLut(ATLAS_CLIMATE_PARAMS.highCoverScaleMm)
function sampleCoverLut(lut, cloudMm) {
  const raw = (cloudMm > 0 ? cloudMm : 0) * COVER_LUT_SCALE
  if (raw >= COVER_LUT_SIZE) return lut[COVER_LUT_SIZE]
  const i = raw | 0
  return lut[i] + (lut[i + 1] - lut[i]) * (raw - i)
}

// Avança o estado por `dtSeconds` (pode ser grande; subdivide pelo CFL).
// `options.averages`, quando presente, acumula diagnósticos por célula:
// { precip, cloudLow, cloudHigh, rain, coverLow, coverHigh } (somas nos passos).
// `options.physics === false` executa só a adveccão (usado nos testes de
// conservação). Devolve estatísticas globais resumidas.
export function stepClimate(grid, state, dtSeconds, options = {}) {
  const dtTotal = Number(dtSeconds)
  if (!(dtTotal > 0) || !Number.isFinite(dtTotal)) return { substeps: 0, dt: 0 }
  const p = ATLAS_CLIMATE_PARAMS
  const { nlon, nlat, count: n, qsat, land, lift, descent, convBand, evapOceanRate, evapLandRate } = grid
  const lowEvapRate = p.lowEvapRate
  const lowEvapRhThreshold = p.lowEvapRhThreshold
  const averages = options.averages || null
  const withPhysics = options.physics !== false
  const thresholdDt = p.cfl / Math.max(1e-12, grid.maxRate)
  const substeps = Math.max(1, Math.min(p.maxSubsteps, Math.ceil(dtTotal / thresholdDt)))
  const dt = dtTotal / substeps
  let scratch = options._scratch
  if (!scratch) {
    scratch = {
      deltaVapor: new Float32Array(n),
      deltaLow: new Float32Array(n),
      deltaHigh: new Float32Array(n),
    }
  }
  const stats = {
    substeps,
    dt: dtTotal,
    evaporation: 0,
    precipitation: 0,
    virga: 0,
    runoff: 0,
    condensation: 0,
  }
  const soilCap = p.soilCapacityMm
  const vaporClause = Math.exp(-dt / p.condensationTau)
  const fallFraction = 1 - Math.exp(-dt / p.rainFallTau)
  const virgaFactor = p.virgaRate * dt
  const autoHighFactor = p.autoHighRate * dt
  const autoLowFactor = p.autoLowRate * dt
  const accFactor = p.accretionRate * dt
  const evapLandDt = dt / soilCap
  const orogFactor = dt * p.orographicEfficiency / p.orographicDepthM
  const descentFactor = dt / p.descentDissipation
  const convFactor = p.convectionRate * dt
  const virgaDryDenom = p.virgaDryRatio
  const condKeep = 1 - vaporClause

  const stateVapor = state.vapor
  const stateLow = state.cloudLow
  const stateHigh = state.cloudHigh
  const stateRain = state.rain
  const stateSoil = state.soil
  const avgPrecip = averages?.precip || null
  const avgCloudLow = averages?.cloudLow || null
  const avgCloudHigh = averages?.cloudHigh || null
  const avgRain = averages?.rain || null
  const avgVapor = averages?.vapor || null
  const avgCoverLow = averages?.coverLow || null
  const avgCoverHigh = averages?.coverHigh || null

  for (let sub = 0; sub < substeps; sub += 1) {
    advectClimateFields(grid, state, dt, scratch)
    if (!withPhysics) continue

    for (let j = 0; j < nlat; j += 1) {
      const row = j * nlon
      for (let i = 0; i < nlon; i += 1) {
        const idx = row + i
        let vapor = stateVapor[idx]
        let low = stateLow[idx]
        let high = stateHigh[idx]
        let rain = stateRain[idx]
        let soil = stateSoil[idx]
        if (!(vapor >= 0)) vapor = 0
        if (!(low >= 0)) low = 0
        if (!(high >= 0)) high = 0
        if (!(rain >= 0)) rain = 0
        if (!(soil >= 0)) soil = 0
        const qs = qsat[idx]

        // 1) Condensação por supersaturação (resfriamento/umidade excessiva).
        if (vapor > qs) {
          const cond = (vapor - qs) * condKeep
          vapor -= cond
          low += cond
          stats.condensation += cond
        }

        // 2) Levantamento orográfico: ar úmido subindo a encosta condensa na
        // camada baixa (nuvens de relevo); a descida a sotavento evapora nuvem.
        const upslope = lift[idx]
        if (upslope > 0) {
          const frac = upslope * orogFactor
          if (frac > 0) {
            const excess = vapor - p.orographicMoistureFloor * qs
            if (excess > 0) {
              const cond = excess * (frac > 0.45 ? 0.45 : frac)
              vapor -= cond
              low += cond
              stats.condensation += cond
            }
          }
        }
        const downslope = descent[idx]
        if (downslope > 0 && low > 0) {
          const frac = downslope * descentFactor
          if (frac > 0) {
            const evap = low * (frac > 0.6 ? 0.6 : frac)
            low -= evap
            vapor += evap
          }
        }

        // 3) Convecção rasa / ZCIT: umidade sobe e forma nuvem alta.
        const conv = convBand[idx]
        if (conv > 0) {
          const excess = vapor - p.convectionMoistureFloor * qs
          if (excess > 0) {
            const frac = convFactor * conv
            const cond = excess * (frac > 0.35 ? 0.35 : frac)
            vapor -= cond
            high += cond
            stats.condensation += cond
          }
        }

        // 3b) Evaporação da nuvem baixa em ar subsaturado: nuvens se mantêm
        // onde o ar está úmido (encostas, ZCIT, oceanos frios) e somem no ar
        // seco dos desertos e da subsidiência.
        if (low > 0) {
          const satFrac = vapor / Math.max(0.1, qs)
          if (satFrac < lowEvapRhThreshold) {
            const dryFrac = (lowEvapRhThreshold - satFrac) / lowEvapRhThreshold
            const evapFrac = lowEvapRate * dryFrac * dt
            const evap = low * (evapFrac > 1 ? 1 : evapFrac)
            low -= evap
            vapor += evap
          }
        }

        // 4) Microfísica de Kessler (mesmas fórmulas de kesslerUpdate).
        if (low > p.autoLowThresholdMm || (low > 0 && rain > 0)) {
          const autoLow = autoLowFactor * (low - p.autoLowThresholdMm)
          const lowToRain = Math.min(low, (autoLow > 0 ? autoLow : 0) + accFactor * low * rain)
          low -= lowToRain
          rain += lowToRain
        }
        if (high > p.autoHighThresholdMm) {
          const highToRain = Math.min(high, autoHighFactor * (high - p.autoHighThresholdMm))
          high -= highToRain
          rain += highToRain
        }

        // 5) Virga e queda até o solo (mesmas fórmulas de rainSettling).
        let groundRain = 0
        if (rain > 0) {
          const dry = 1 - vapor / Math.max(0.1, virgaDryDenom * qs)
          const vf = virgaFactor * (dry > 0 ? (dry > 1 ? 1 : dry) : 0)
          const virga = rain * (vf > 1 ? 1 : vf)
          rain -= virga
          vapor += virga
          stats.virga += virga
          groundRain = rain * fallFraction
          rain -= groundRain
          stats.precipitation += groundRain
        }

        // 6) Destino da chuva no solo (balde) ou no oceano.
        if (land[idx]) {
          if (groundRain > 0) {
            const room = soilCap - soil
            const infiltrated = room > 0 ? (room < groundRain ? room : groundRain) : 0
            soil += infiltrated
            stats.runoff += groundRain - infiltrated
          }
          // 7) Evaporação da terra a partir do solo.
          if (soil > 0) {
            const evap = evapLandDt * evapLandRate[idx] * soil
            const actual = evap > soil ? soil : evap
            soil -= actual
            vapor += actual
            stats.evaporation += actual
          }
        } else {
          stats.runoff += groundRain // volta ao oceano (fora do balde de solo)
          vapor += dt * evapOceanRate[idx]
          stats.evaporation += dt * evapOceanRate[idx]
        }

        // 8) Limites de segurança (nunca NaN, nunca negativo).
        if (!(vapor >= 0)) vapor = 0
        if (!(low >= 0)) low = 0
        if (!(high >= 0)) high = 0
        if (!(rain >= 0)) rain = 0
        if (!(soil >= 0)) soil = 0
        stateVapor[idx] = vapor
        stateLow[idx] = low
        stateHigh[idx] = high
        stateRain[idx] = rain
        stateSoil[idx] = soil > soilCap ? soilCap : soil

        if (averages) {
          if (avgPrecip) avgPrecip[idx] += groundRain
          if (avgCloudLow) avgCloudLow[idx] += low
          if (avgCloudHigh) avgCloudHigh[idx] += high
          if (avgRain) avgRain[idx] += rain
          if (avgVapor) avgVapor[idx] += vapor
          // Cobertura média ponderada pelo tempo do subpasso (segundos).
          if (avgCoverLow) avgCoverLow[idx] += sampleCoverLut(LOW_COVER_LUT, low) * dt
          if (avgCoverHigh) avgCoverHigh[idx] += sampleCoverLut(HIGH_COVER_LUT, high) * dt
        }
      }
    }
  }

  // Média simples por passo para o diagnóstico global (não é usado pelo runtime).
  if (withPhysics) {
    const cells = n
    stats.evaporation = stats.evaporation / cells / substeps
    stats.precipitation = stats.precipitation / cells / substeps
    stats.virga = stats.virga / cells / substeps
    stats.runoff = stats.runoff / cells / substeps
    stats.condensation = stats.condensation / cells / substeps
  }
  return stats
}

// ─── Climatologia a partir de acumuladores do spin-up ───────────────────────

// Converte acumuladores (somados em cada subpasso de `stepClimate`) em campos
// anuais/médios. `totalSeconds` é o tempo total simulado do período.
export function buildClimatology(accumulators, totalSeconds, grid) {
  const n = grid.count
  const precipAnnual = new Float32Array(n)
  const aridity = new Float32Array(n)
  const coverLow = new Float32Array(n)
  const coverHigh = new Float32Array(n)
  const scale = SECONDS_PER_YEAR / Math.max(1, totalSeconds)
  const invSeconds = 1 / Math.max(1e-9, totalSeconds)
  for (let i = 0; i < n; i += 1) {
    const precip = Math.max(0, (accumulators.precip?.[i] || 0) * scale) // mm/ano
    const pet = Math.max(1, grid.pet[i])
    precipAnnual[i] = precip
    aridity[i] = Math.max(0, Math.min(ATLAS_CLIMATE_ARIDITY_BYTE_SCALE, precip / pet))
    coverLow[i] = Math.max(0, Math.min(1, (accumulators.coverLow?.[i] || 0) * invSeconds))
    coverHigh[i] = Math.max(0, Math.min(1, (accumulators.coverHigh?.[i] || 0) * invSeconds))
  }
  return { precipAnnual, aridity, coverLow, coverHigh }
}

// ─── Quantização e formato dos arquivos de public/atlas/climate ──────────────
// Binários little-endian, compactados em gzip no gerador. Constantes únicas
// para o gerador, o runtime e os testes.

export const ATLAS_CLIMATE_QUANT = Object.freeze({
  elevationScale: 4, // 0,25 m por unidade (u16)
  windScale: 4, // 0,25 m/s por unidade (i8, ±31,75 m/s)
  vaporScale: 40, // 0,025 mm por unidade (u16, até 1638 mm)
  cloudScale: 25, // 0,04 mm por unidade (u8, até 10,2 mm)
  rainScale: 25, // 0,04 mm por unidade (u8, até 10,2 mm)
  soilScale: 0.5, // 2 mm por unidade (u8, até 510 mm)
  precipScale: 1, // 1 mm/ano por unidade (u16, até 65535 mm/ano)
  aridityScale: ATLAS_CLIMATE_ARIDITY_BYTE_SCALE, // índice 2,0 = 255
  coverScale: 255, // fração 0..1 = 0..255
})

function clampByte(value, max = 255) {
  const rounded = Math.round(Number(value) || 0)
  return rounded < 0 ? 0 : rounded > max ? max : rounded
}

export function quantizeElevation(elevation) {
  const out = new Uint16Array(elevation.length)
  const scale = ATLAS_CLIMATE_QUANT.elevationScale
  for (let i = 0; i < elevation.length; i += 1) {
    const value = Math.max(0, Number(elevation[i]) || 0)
    out[i] = clampByte(value * scale, 65535)
  }
  return out
}

export function dequantizeElevation(quantized) {
  const out = new Float32Array(quantized.length)
  const scale = ATLAS_CLIMATE_QUANT.elevationScale
  for (let i = 0; i < quantized.length; i += 1) out[i] = quantized[i] / scale
  return out
}

// Layout de winds.bin (little-endian, 4 bytes por célula, i8):
//   [4i] u centro, [4i+1] v centro, [4i+2] u na face leste, [4i+3] v na face norte.
// Guardar as faces permite ao runtime continuar a advecção exatamente com o
// mesmo campo mass-consistente do spin-up, sem recalcular a projeção.
export function quantizeWinds(u, v, uE = null, vN = null) {
  const n = u.length
  const out = new Int8Array(n * 4)
  const scale = ATLAS_CLIMATE_QUANT.windScale
  const clampSigned = value => {
    const rounded = Math.round(Number(value) || 0)
    return rounded < -127 ? -127 : rounded > 127 ? 127 : rounded
  }
  for (let i = 0; i < n; i += 1) {
    out[i * 4] = clampSigned((Number(u[i]) || 0) * scale)
    out[i * 4 + 1] = clampSigned((Number(v[i]) || 0) * scale)
    out[i * 4 + 2] = clampSigned((Number(uE?.[i]) || 0) * scale)
    out[i * 4 + 3] = clampSigned((Number(vN?.[i]) || 0) * scale)
  }
  return out
}

export function dequantizeWinds(quantized) {
  const n = quantized.length >> 2
  const u = new Float32Array(n)
  const v = new Float32Array(n)
  const uE = new Float32Array(n)
  const vN = new Float32Array(n)
  const inv = 1 / ATLAS_CLIMATE_QUANT.windScale
  for (let i = 0; i < n; i += 1) {
    u[i] = quantized[i * 4] * inv
    v[i] = quantized[i * 4 + 1] * inv
    uE[i] = quantized[i * 4 + 2] * inv
    vN[i] = quantized[i * 4 + 3] * inv
  }
  return { u, v, uE, vN }
}

// Layout de state.bin (little-endian, 6 bytes por célula):
//   [0 .. 2N)   vapor (u16)
//   [2N .. 3N)  cloudLow (u8)
//   [3N .. 4N)  cloudHigh (u8)
//   [4N .. 5N)  rain (u8)
//   [5N .. 6N)  soil (u8)
export function stateBinSize(n) {
  return n * 6
}

export function encodeStateBin(state) {
  const n = state.vapor.length
  const buffer = new ArrayBuffer(stateBinSize(n))
  const vapor = new Uint16Array(buffer, 0, n)
  const bytes = new Uint8Array(buffer)
  const q = ATLAS_CLIMATE_QUANT
  for (let i = 0; i < n; i += 1) {
    vapor[i] = clampByte((state.vapor[i] || 0) * q.vaporScale, 65535)
    bytes[2 * n + i] = clampByte((state.cloudLow[i] || 0) * q.cloudScale)
    bytes[3 * n + i] = clampByte((state.cloudHigh[i] || 0) * q.cloudScale)
    bytes[4 * n + i] = clampByte((state.rain[i] || 0) * q.rainScale)
    bytes[5 * n + i] = clampByte((state.soil[i] || 0) * q.soilScale)
  }
  return buffer
}

export function decodeStateBin(buffer, n = (buffer.byteLength / 6) | 0) {
  const bytes = new Uint8Array(buffer)
  const vaporView = new Uint16Array(buffer, 0, n)
  const q = ATLAS_CLIMATE_QUANT
  const state = {
    vapor: new Float32Array(n),
    cloudLow: new Float32Array(n),
    cloudHigh: new Float32Array(n),
    rain: new Float32Array(n),
    soil: new Float32Array(n),
  }
  for (let i = 0; i < n; i += 1) {
    state.vapor[i] = vaporView[i] / q.vaporScale
    state.cloudLow[i] = bytes[2 * n + i] / q.cloudScale
    state.cloudHigh[i] = bytes[3 * n + i] / q.cloudScale
    state.rain[i] = bytes[4 * n + i] / q.rainScale
    state.soil[i] = bytes[5 * n + i] / q.soilScale
  }
  return state
}

// Layout de climate.bin (little-endian, 5 bytes por célula):
//   [0 .. 2N)   precipitação anual (u16, mm/ano)
//   [2N .. 3N)  índice de aridez (u8; índice 2,0 = 255)
//   [3N .. 4N)  cobertura baixa média (u8, 0..255)
//   [4N .. 5N)  cobertura alta média (u8, 0..255)
export function climateBinSize(n) {
  return n * 5
}

export function encodeClimateBin(climate) {
  const n = climate.precipAnnual.length
  const buffer = new ArrayBuffer(climateBinSize(n))
  const precip = new Uint16Array(buffer, 0, n)
  const bytes = new Uint8Array(buffer)
  const q = ATLAS_CLIMATE_QUANT
  for (let i = 0; i < n; i += 1) {
    precip[i] = clampByte((climate.precipAnnual[i] || 0) * q.precipScale, 65535)
    bytes[2 * n + i] = clampByte((climate.aridity[i] || 0) / q.aridityScale * 255)
    bytes[3 * n + i] = clampByte((climate.coverLow[i] || 0) * q.coverScale)
    bytes[4 * n + i] = clampByte((climate.coverHigh[i] || 0) * q.coverScale)
  }
  return buffer
}

export function decodeClimateBin(buffer, n = (buffer.byteLength / 5) | 0) {
  const bytes = new Uint8Array(buffer)
  const precipView = new Uint16Array(buffer, 0, n)
  const q = ATLAS_CLIMATE_QUANT
  const climate = {
    precipAnnual: new Float32Array(n),
    aridity: new Float32Array(n),
    coverLow: new Float32Array(n),
    coverHigh: new Float32Array(n),
  }
  for (let i = 0; i < n; i += 1) {
    climate.precipAnnual[i] = precipView[i] / q.precipScale
    climate.aridity[i] = (bytes[2 * n + i] / 255) * q.aridityScale
    climate.coverLow[i] = bytes[3 * n + i] / q.coverScale
    climate.coverHigh[i] = bytes[4 * n + i] / q.coverScale
  }
  return climate
}

// Amostra o clima em um ponto (lat/lon) combinando os campos climatológicos
// com o vento local quantizado. Usado pelo card do lugar e pelos testes.
export function sampleClimateAt(climate, windU, windV, lat, lon) {
  const precipMm = bilinearSample(climate.precipAnnual, lat, lon)
  const aridity = bilinearSample(climate.aridity, lat, lon)
  const coverLow = bilinearSample(climate.coverLow, lat, lon)
  const coverHigh = bilinearSample(climate.coverHigh, lat, lon)
  const wind = bilinearSamplePair(windU, windV, lat, lon)
  const windSpeed = Math.hypot(wind.u, wind.v)
  const climateClass = climateClassForAridity(aridity)
  return {
    precipAnnualMm: precipMm,
    aridity,
    coverLow,
    coverHigh,
    cloudCover: Math.max(coverLow, coverHigh),
    climateClass,
    windU: wind.u,
    windV: wind.v,
    windSpeed,
    windDirectionDeg: (Math.atan2(-wind.u, -wind.v) * 180 / Math.PI + 360) % 360,
  }
}

export function describeWindDirection(u, v) {
  const direction = (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360
  const names = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO']
  return names[Math.round(direction / 45) % 8]
}

export function formatSimulatedTime(days) {
  const value = Math.max(0, Number(days) || 0)
  if (value < 1) return `${Math.round(value * 24)} h`
  if (value < 60) return `${value.toFixed(1).replace('.', ',')} dias`
  return `${Math.round(value)} dias`
}
