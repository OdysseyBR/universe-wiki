// ─── Atmosfera visual do Atlas (módulo PURO) ────────────────────────────────
// Constantes e funções sem DOM/WebGL usadas pela camada WebGL de nuvens/chuva
// (src/lib/atlasAtmosphereLayers.js), pelo passe de scattering em
// src/lib/atlasLighting.js, pelas setas de vento e pelos testes.
//
// Convenção do globo do MapLibre (a mesma de `angularCoordinatesRadiansToVector`
// em maplibre-gl): para (lon, lat) em radianos,
//   x = sen(lon)·cos(lat),  y = sen(lat),  z = cos(lon)·cos(lat)
// O raio da esfera unitária é 1 e uma altitude h (m) vira raio 1 + h/R, com
// R = 6371008.8 m. O relevo visual do MapLibre é exagerado por
// `reliefExaggerationForZoom` (shared/atlasRelief.js); as nuvens baixas usam o
// mesmo exagero para acompanhar o relevo sem atravessá-lo.

import {
  ATLAS_CLIMATE_QUANT, ATLAS_CLIMATE_EARTH_RADIUS,
  climateClassForAridity, normalizeLongitude,
} from './atlasClimate.js'
import { reliefExaggerationForZoom } from './atlasRelief.js'

const DEG = Math.PI / 180

// ─── Camadas e ordem ────────────────────────────────────────────────────────
// Empilhamento sobre o relevo e abaixo de atlas-lighting:
//   raster/relief → overlay climático → nuvens/chuva → setas de vento → luz
export const ATLAS_CLIMATE_OVERLAY_LAYER_ID = 'atlas-climate-overlay'
export const ATLAS_CLOUDS_LAYER_ID = 'atlas-clouds'
export const ATLAS_WIND_ARROWS_LAYER_ID = 'atlas-wind-arrows'
export const ATLAS_ATMOSPHERE_LAYER_IDS = Object.freeze([
  ATLAS_CLIMATE_OVERLAY_LAYER_ID,
  ATLAS_CLOUDS_LAYER_ID,
  ATLAS_WIND_ARROWS_LAYER_ID,
])
export const ATLAS_ATMOSPHERE_SOURCE_ID = 'atlas-atmosphere'

// ─── Parâmetros visuais ─────────────────────────────────────────────────────
export const ATLAS_ATMOSPHERE_DEFAULTS = Object.freeze({
  // Base das nuvens baixas (NCL) e folga mínima acima do terreno visual, em
  // metros nominais (multiplicados pelo exagero do relevo no zoom atual).
  cloudBaseM: 860,
  cloudClearanceM: 320,
  rainClearanceM: 90,
  // Folga do overlay climático acima do relevo visual (metros nominais). O
  // overlay é desenhado sem teste de profundidade; a folga pequena evita que
  // picos do DEM de alta resolução o cubram sem criar paralaxe visível.
  overlayClearanceM: 30,

  // Nuvem alta: piso visual em raios do globo e folga acima do topo das
  // nuvens baixas no zoom local (o exagero do relevo cresce até 160×).
  highCloudMinAltitudeM: 170000,
  highCloudGap: 0.012,

  // Escalas de leitura dos campos (mm de coluna) → densidade visual.
  // Calibradas com os campos do spin-up: nuvem baixa ~0,44 mm (mediana),
  // nuvem alta ~0,8 mm nas médias latitudes e 3–5 mm na ZCIT, chuva 0,04–0,2 mm.
  lowCloudScaleMm: 1.0,
  highCloudScaleMm: 2.0,
  rainScaleMm: 0.18,
  lowCloudThreshold: 0.25,
  lowCloudSoftness: 0.55,
  highCloudThreshold: 0.18,
  highCloudSoftness: 0.50,
  rainThreshold: 0.08,
  rainSoftness: 0.32,

  cloudsOpacity: 0.86,
  rainOpacity: 0.50,
  overlayOpacity: 0.72,
  windOpacity: 0.62,
})

// Limites usados na textura RGBA8 de campos (R elevação, G nuvem baixa,
// B chuva, A nuvem alta).
export const ATLAS_FIELD_TEXTURE_RANGE = Object.freeze({
  elevationM: 2000,
  cloudMm: ATLAS_CLIMATE_QUANT.cloudScale > 0 ? 255 / ATLAS_CLIMATE_QUANT.cloudScale : 10.2,
  rainMm: 255 / ATLAS_CLIMATE_QUANT.rainScale,
})
export const ATLAS_WIND_TEXTURE_RANGE = 24 // m/s (u,v normalizados em ±24)

// ─── Coordenadas e amostragem ───────────────────────────────────────────────

export function lonLatToGlobeVector(lat, lon, radius = 1) {
  const latRad = Number(lat) * DEG
  const lonRad = Number(lon) * DEG
  const cosLat = Math.cos(latRad)
  return [
    Math.sin(lonRad) * cosLat * radius,
    Math.sin(latRad) * radius,
    Math.cos(lonRad) * cosLat * radius,
  ]
}

export function globeVectorToLonLat(x, y, z) {
  const length = Math.hypot(x, y, z) || 1
  const ny = Math.max(-1, Math.min(1, y / length))
  const lat = Math.asin(ny) / DEG
  const lon = Math.atan2(x, z) / DEG
  return { lat, lon: normalizeLongitude(lon) }
}

export function lonLatToEquirectUv(lat, lon) {
  return {
    u: (normalizeLongitude(lon) + 180) / 360,
    v: (90 - Math.max(-90, Math.min(90, Number(lat) || 0))) / 180,
  }
}

export function equirectUvToLonLat(u, v) {
  const wrapU = ((Number(u) % 1) + 1) % 1
  const clampV = Math.max(0, Math.min(1, Number(v) || 0))
  return { lon: wrapU * 360 - 180, lat: 90 - clampV * 180 }
}

// Raios visuais das camadas (em raios do globo). O relevo visual é a elevação
// nominal vezes o exagero do zoom (o mesmo de `setTerrain`).
export function terrainVisualMeters(elevationM, zoom) {
  const h = Math.max(0, Number(elevationM) || 0)
  return h * reliefExaggerationForZoom(zoom)
}

export function lowCloudShellRadius(elevationM, zoom, options = {}) {
  const cfg = { ...ATLAS_ATMOSPHERE_DEFAULTS, ...options }
  const exag = reliefExaggerationForZoom(zoom)
  const h = Math.max(0, Number(elevationM) || 0)
  // Base no NCL (cloudBaseM) vezes o exagero; nunca abaixo do terreno visual
  // mais a folga de segurança (cloudClearanceM), também exagerados.
  const altitudeM = Math.max(cfg.cloudBaseM * exag, (h + cfg.cloudClearanceM) * exag)
  return 1 + altitudeM / ATLAS_CLIMATE_EARTH_RADIUS
}

export function rainShellRadius(elevationM, zoom, options = {}) {
  const cfg = { ...ATLAS_ATMOSPHERE_DEFAULTS, ...options }
  const exag = reliefExaggerationForZoom(zoom)
  const h = Math.max(0, Number(elevationM) || 0)
  const altitudeM = Math.max((h + cfg.rainClearanceM) * exag, cfg.cloudBaseM * 0.55 * exag)
  return 1 + altitudeM / ATLAS_CLIMATE_EARTH_RADIUS
}

export function highCloudShellRadius(zoom, options = {}) {
  const cfg = { ...ATLAS_ATMOSPHERE_DEFAULTS, ...options }
  const exag = reliefExaggerationForZoom(zoom)
  const topLow = (1640 + cfg.cloudClearanceM) * exag / ATLAS_CLIMATE_EARTH_RADIUS
  return 1 + Math.max(
    cfg.highCloudMinAltitudeM / ATLAS_CLIMATE_EARTH_RADIUS,
    topLow + cfg.highCloudGap
  )
}

export function windArrowsShellRadius(zoom, options = {}) {
  return highCloudShellRadius(zoom, options) + 0.015
}

// ─── Densidade visual das nuvens e chuva ─────────────────────────────────────

export function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0 : 1
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function cloudDensity(cloudMm, {
  threshold = ATLAS_ATMOSPHERE_DEFAULTS.lowCloudThreshold,
  softness = ATLAS_ATMOSPHERE_DEFAULTS.lowCloudSoftness,
  scaleMm = ATLAS_ATMOSPHERE_DEFAULTS.lowCloudScaleMm,
} = {}) {
  const value = Math.max(0, Number(cloudMm) || 0) / Math.max(0.001, scaleMm)
  if (value <= 0) return 0
  return smoothstep(threshold, threshold + softness, value)
}

export function lowCloudDensity(cloudLowMm) {
  return cloudDensity(cloudLowMm, {
    threshold: ATLAS_ATMOSPHERE_DEFAULTS.lowCloudThreshold,
    softness: ATLAS_ATMOSPHERE_DEFAULTS.lowCloudSoftness,
    scaleMm: ATLAS_ATMOSPHERE_DEFAULTS.lowCloudScaleMm,
  })
}

export function highCloudDensity(cloudHighMm) {
  return cloudDensity(cloudHighMm, {
    threshold: ATLAS_ATMOSPHERE_DEFAULTS.highCloudThreshold,
    softness: ATLAS_ATMOSPHERE_DEFAULTS.highCloudSoftness,
    scaleMm: ATLAS_ATMOSPHERE_DEFAULTS.highCloudScaleMm,
  })
}

export function rainOpacity(rainMm) {
  const value = Math.max(0, Number(rainMm) || 0) / ATLAS_ATMOSPHERE_DEFAULTS.rainScaleMm
  if (value <= 0) return 0
  return smoothstep(
    ATLAS_ATMOSPHERE_DEFAULTS.rainThreshold,
    ATLAS_ATMOSPHERE_DEFAULTS.rainThreshold + ATLAS_ATMOSPHERE_DEFAULTS.rainSoftness,
    value
  )
}

// ─── Texturas RGBA8 ──────────────────────────────────────────────────────────

function byte(value) {
  const v = Math.round(Number(value) || 0)
  return v < 0 ? 0 : v > 255 ? 255 : v
}

// R = elevação/2000 m · G = nuvem baixa · B = chuva · A = nuvem alta.
export function encodeAtlasFieldTexture(state, elevation) {
  const n = state.cloudLow.length
  const out = new Uint8Array(n * 4)
  const range = ATLAS_FIELD_TEXTURE_RANGE
  const q = ATLAS_CLIMATE_QUANT
  for (let i = 0; i < n; i += 1) {
    out[i * 4] = byte(((Number(elevation?.[i]) || 0) / range.elevationM) * 255)
    out[i * 4 + 1] = byte((Number(state.cloudLow[i]) || 0) * q.cloudScale)
    out[i * 4 + 2] = byte((Number(state.rain[i]) || 0) * q.rainScale)
    out[i * 4 + 3] = byte((Number(state.cloudHigh[i]) || 0) * q.cloudScale)
  }
  return out
}

// R = u, G = v (normalizados em ±ATLAS_WIND_TEXTURE_RANGE); B = velocidade normalizada; A = 255.
export function encodeAtlasWindTexture(u, v) {
  const n = u.length
  const out = new Uint8Array(n * 4)
  const range = ATLAS_WIND_TEXTURE_RANGE
  for (let i = 0; i < n; i += 1) {
    const wu = Math.max(-range, Math.min(range, Number(u[i]) || 0))
    const wv = Math.max(-range, Math.min(range, Number(v[i]) || 0))
    out[i * 4] = byte((wu / range * 0.5 + 0.5) * 255)
    out[i * 4 + 1] = byte((wv / range * 0.5 + 0.5) * 255)
    out[i * 4 + 2] = byte((Math.min(range, Math.hypot(wu, wv)) / range) * 255)
    out[i * 4 + 3] = 255
  }
  return out
}

// Cor do overlay climático (RGBA8, alfa reto): seca = ocre/terroso,
// semiárida = amarelo-esverdeado, úmida = verde-azulado a azul profundo.
export function climateOverlayRgba(precipAnnualMm, aridityIndex) {
  const precip = Math.max(0, Number(precipAnnualMm) || 0)
  const aridity = Math.max(0, Number(aridityIndex) || 0)
  const cls = climateClassForAridity(aridity)
  const mix = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t)
  let rgb
  let alpha
  if (cls.id === 'arido') {
    const t = Math.max(0, Math.min(1, aridity / 0.25))
    rgb = mix([196, 92, 50], [222, 152, 74], t)
    alpha = 0.62
  } else if (cls.id === 'semi') {
    const t = Math.max(0, Math.min(1, (aridity - 0.25) / 0.35))
    rgb = mix([222, 152, 74], [150, 176, 98], t)
    alpha = 0.56
  } else {
    const wet = Math.max(0, Math.min(1, (aridity - 0.6) / 0.9))
    const rainy = Math.max(0, Math.min(1, precip / 2600))
    rgb = mix([112, 174, 118], [38, 104, 168], Math.max(wet, rainy))
    alpha = 0.54 + 0.10 * rainy
  }
  return [byte(rgb[0]), byte(rgb[1]), byte(rgb[2]), byte(alpha * 255)]
}

export function encodeAtlasClimateTexture(climate) {
  const n = climate.precipAnnual.length
  const out = new Uint8Array(n * 4)
  for (let i = 0; i < n; i += 1) {
    const rgba = climateOverlayRgba(climate.precipAnnual[i], climate.aridity[i])
    out[i * 4] = rgba[0]
    out[i * 4 + 1] = rgba[1]
    out[i * 4 + 2] = rgba[2]
    out[i * 4 + 3] = rgba[3]
  }
  return out
}

// ─── Scattering atmosférico (compartilhado com atlas-lighting) ──────────────

// Termos de atmosfera no disco: Rayleigh (azul, mais forte na borda e no lado
// iluminado), Mie direcional (halo quente perto do sol) e brilho interno.
export const ATLAS_SCATTERING_DEFAULTS = Object.freeze({
  haze: 0.10,
  rayleighColor: [0.42, 0.66, 1.0],
  warmColor: [1.0, 0.72, 0.44],
  forward: 0.30,
  mieG: 0.72,
  rimBoost: 0.72, // fração do halo externo que segue o lado do sol
})

const clampCos = value => {
  const v = Number(value)
  if (!Number.isFinite(v)) return 0
  return v < -1 ? -1 : v > 1 ? 1 : v
}

export function rayleighPhase(cosTheta) {
  return 0.75 * (1 + clampCos(cosTheta) ** 2)
}

// Henyey-Greenstein normalizado para 0..1 (aproximação prática de Mie).
export function mieForwardScatter(cosTheta, g = ATLAS_SCATTERING_DEFAULTS.mieG) {
  const c = clampCos(cosTheta)
  const gg = Math.max(0, Math.min(0.95, Number.isFinite(g) ? g : ATLAS_SCATTERING_DEFAULTS.mieG))
  const denom = Math.max(1e-4, 1 + gg * gg - 2 * gg * c)
  const phase = (1 - gg * gg) / (denom * Math.sqrt(denom))
  return Math.max(0, Math.min(1, phase / 5.8))
}

// Intensidade do espalhamento interno no fragmento do globo: depende do ângulo
// com o sol (ndl), da proximidade da borda (nz) e do lado do sol na tela.
export function atmosphereScattering({ ndl = 0, nz = 1, params = ATLAS_SCATTERING_DEFAULTS } = {}) {
  const cosT = clampCos(ndl)
  const rawNz = Number(nz)
  const edge = 1 - Math.max(0, Math.min(1, Number.isFinite(rawNz) ? rawNz : 1))
  const day = 0.25 + 0.75 * smoothstep(-0.35, 0.55, cosT)
  const limb = edge ** 2.4
  const rayleigh = params.haze * (0.35 + 0.65 * day) * (0.45 + 1.95 * limb)
  const mie = params.forward * mieForwardScatter(cosT, params.mieG) * (0.45 + 0.55 * edge)
  return { rayleigh, mie, total: rayleigh + mie }
}

// ─── Setas de vento ──────────────────────────────────────────────────────────

export function windArrowSpacingDeg(zoom) {
  const z = Number(zoom) || 0
  if (z < 1.25) return 22.5
  if (z < 2.25) return 15
  if (z < 3.25) return 10
  if (z < 4.25) return 5
  if (z < 5.5) return 2.5
  return 1.5
}

// Comprimento relativo da seta (0,45..1,25) pela intensidade do vento.
export function windArrowStrength(speed) {
  const s = Math.max(0, Number(speed) || 0)
  return Math.max(0.45, Math.min(1.25, 0.42 + s / 16))
}

// Base ortonormal tangente no ponto do globo para orientar a seta pelo vento
// (u para leste, v para norte). Devolve vetores unitários em R³.
export function windArrowFrame(lat, lon, u, v) {
  const latRad = Number(lat) * DEG
  const lonRad = Number(lon) * DEG
  const sinLat = Math.sin(latRad)
  const cosLat = Math.cos(latRad)
  const sinLon = Math.sin(lonRad)
  const cosLon = Math.cos(lonRad)
  const origin = [sinLon * cosLat, sinLat, cosLon * cosLat]
  const east = [cosLon, 0, -sinLon]
  const north = [-sinLat * sinLon, cosLat, -sinLat * cosLon]
  const wu = Number(u) || 0
  const wv = Number(v) || 0
  let axis = [
    east[0] * wu + north[0] * wv,
    east[1] * wu + north[1] * wv,
    east[2] * wu + north[2] * wv,
  ]
  const len = Math.hypot(axis[0], axis[1], axis[2])
  if (!(len > 1e-6)) {
    // Sem vento: usa o leste local como direção neutra, sempre tangente.
    axis = [east[0], east[1], east[2]]
  } else {
    axis = [axis[0] / len, axis[1] / len, axis[2] / len]
  }
  // side = origin × axis (tangente, perpendicular à direção do vento).
  let side = [
    origin[1] * axis[2] - origin[2] * axis[1],
    origin[2] * axis[0] - origin[0] * axis[2],
    origin[0] * axis[1] - origin[1] * axis[0],
  ]
  const sideLen = Math.hypot(side[0], side[1], side[2]) || 1
  side = [side[0] / sideLen, side[1] / sideLen, side[2] / sideLen]
  return { origin, axis, side }
}

// Lista de pontos (lat/lon) das setas para o zoom, com defasagem alternada
// entre linhas para não parecer uma grade rígida.
export function windArrowPoints(zoom) {
  const spacing = windArrowSpacingDeg(zoom)
  const points = []
  let row = 0
  for (let lat = 78 - spacing * 0.5; lat >= -78; lat -= spacing) {
    const offset = (row % 2) * spacing * 0.5
    for (let lon = -180 + offset; lon < 180; lon += spacing) {
      points.push({ lat, lon: normalizeLongitude(lon) })
    }
    row += 1
  }
  return points
}

// ─── Apresentação (card e controles) ────────────────────────────────────────

export function formatPrecipAnnual(mm) {
  const value = Math.max(0, Number(mm) || 0)
  if (value >= 1000) return `${Math.round(value).toLocaleString('pt-BR')} mm/ano`
  return `${Math.round(value)} mm/ano`
}

export function formatPercent(fraction) {
  return `${Math.round(Math.max(0, Math.min(1, Number(fraction) || 0)) * 100)}%`
}

export function formatWindSpeed(speed) {
  return `${(Math.max(0, Number(speed) || 0)).toFixed(1).replace('.', ',')} m/s`
}

export function atmosphereLayerSpecs() {
  return ATLAS_ATMOSPHERE_LAYER_IDS.map(id => ({ id, type: 'custom', renderingMode: '3d' }))
}
