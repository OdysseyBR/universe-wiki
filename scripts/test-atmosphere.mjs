// ─── Teste da atmosfera visual do Atlas (shared/atlasAtmosphere.js) ─────────
// Uso:  node scripts/test-atmosphere.mjs
// Valida convenção de coordenadas do globo, UV equirretangular, raios das
// camadas (nuvens/chuva/setas) contra o relevo exagerado, densidades visuais,
// texturas RGBA8, overlay climático, scattering, setas de vento e formatação.

import {
  ATLAS_CLIMATE_OVERLAY_LAYER_ID, ATLAS_CLOUDS_LAYER_ID, ATLAS_WIND_ARROWS_LAYER_ID,
  ATLAS_ATMOSPHERE_LAYER_IDS, ATLAS_ATMOSPHERE_SOURCE_ID, ATLAS_ATMOSPHERE_DEFAULTS,
  ATLAS_FIELD_TEXTURE_RANGE, ATLAS_WIND_TEXTURE_RANGE, ATLAS_SCATTERING_DEFAULTS,
  lonLatToGlobeVector, globeVectorToLonLat, lonLatToEquirectUv, equirectUvToLonLat,
  terrainVisualMeters, lowCloudShellRadius, rainShellRadius, highCloudShellRadius,
  windArrowsShellRadius, smoothstep, cloudDensity, lowCloudDensity, highCloudDensity,
  rainOpacity, encodeAtlasFieldTexture, encodeAtlasWindTexture, climateOverlayRgba,
  encodeAtlasClimateTexture, rayleighPhase, mieForwardScatter, atmosphereScattering,
  windArrowSpacingDeg, windArrowStrength, windArrowFrame, windArrowPoints,
  formatPrecipAnnual, formatPercent, formatWindSpeed, atmosphereLayerSpecs,
} from '../shared/atlasAtmosphere.js'
import { ATLAS_CLIMATE_EARTH_RADIUS, ATLAS_CLIMATE_CELL_COUNT } from '../shared/atlasClimate.js'
import { reliefExaggerationForZoom, ATLAS_RELIEF_EXAGGERATION_STEPS } from '../shared/atlasRelief.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps
const closeVec = (a, b, eps = 1e-6) => a.every((v, i) => approx(v, b[i], eps))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = a => Math.hypot(a[0], a[1], a[2])

console.log('Camadas, IDs e padrões')
check('IDs das camadas distintos e na ordem overlay → nuvens → setas',
  ATLAS_ATMOSPHERE_LAYER_IDS.length === 3
  && ATLAS_ATMOSPHERE_LAYER_IDS[0] === ATLAS_CLIMATE_OVERLAY_LAYER_ID
  && ATLAS_ATMOSPHERE_LAYER_IDS[1] === ATLAS_CLOUDS_LAYER_ID
  && ATLAS_ATMOSPHERE_LAYER_IDS[2] === ATLAS_WIND_ARROWS_LAYER_ID
  && new Set(ATLAS_ATMOSPHERE_LAYER_IDS).size === 3
  && ATLAS_ATMOSPHERE_LAYER_IDS.every(id => id.startsWith('atlas-') && id !== 'atlas-lighting'))
check('especificação das camadas custom 3D', (() => {
  const specs = atmosphereLayerSpecs()
  return specs.length === 3 && specs.every((spec, i) => spec.id === ATLAS_ATMOSPHERE_LAYER_IDS[i]
    && spec.type === 'custom' && spec.renderingMode === '3d')
})())
check('constantes congeladas', Object.isFrozen(ATLAS_ATMOSPHERE_DEFAULTS) && Object.isFrozen(ATLAS_ATMOSPHERE_LAYER_IDS)
  && Object.isFrozen(ATLAS_FIELD_TEXTURE_RANGE) && Object.isFrozen(ATLAS_SCATTERING_DEFAULTS))
check('padrões visuais positivos e coerentes', ATLAS_ATMOSPHERE_DEFAULTS.lowCloudScaleMm > 0
  && ATLAS_ATMOSPHERE_DEFAULTS.lowCloudScaleMm < ATLAS_ATMOSPHERE_DEFAULTS.highCloudScaleMm
  && ATLAS_ATMOSPHERE_DEFAULTS.lowCloudThreshold > 0 && ATLAS_ATMOSPHERE_DEFAULTS.lowCloudSoftness > 0
  && ATLAS_ATMOSPHERE_DEFAULTS.cloudsOpacity > 0.5 && ATLAS_ATMOSPHERE_DEFAULTS.cloudsOpacity <= 1
  && ATLAS_ATMOSPHERE_SOURCE_ID === 'atlas-atmosphere')

console.log('Coordenadas do globo e UV equirretangular')
check('convenção do MapLibre: x=sen(lon)cos(lat), y=sen(lat), z=cos(lon)cos(lat)', (() => {
  const cases = [
    [0, 0, [0, 0, 1]],
    [0, 90, [1, 0, 0]],
    [0, -90, [-1, 0, 0]],
    [0, 45, [Math.SQRT1_2, 0, Math.SQRT1_2]],
    [90, 0, [0, 1, 0]],
    [45, 45, [0.5, Math.SQRT1_2, 0.5]],
  ]
  return cases.every(([lat, lon, expected]) => closeVec(lonLatToGlobeVector(lat, lon), expected, 1e-9))
})())
check('raio do vetor acompanha o parâmetro', closeVec(lonLatToGlobeVector(20, 30, 2.5), lonLatToGlobeVector(20, 30, 1).map(v => v * 2.5), 1e-9))
check('inversão vetor → lat/lon', (() => {
  const pairs = [[0, 0], [12.3, -45.6], [-72.1, 119.4], [89, 179.9], [-89, -179.9], [0, 180], [0, -180]]
  for (const [lat, lon] of pairs) {
    const v = lonLatToGlobeVector(lat, lon)
    const back = globeVectorToLonLat(v[0], v[1], v[2])
    if (!approx(back.lat, lat, 0.02)) return false
    const dLon = Math.abs((((back.lon - lon) % 360) + 540) % 360 - 180)
    if (dLon > 0.05) return false
  }
  return true
})())
check('inversão normaliza longitude em [-180, 180)', (() => {
  const back = globeVectorToLonLat(...lonLatToGlobeVector(10, 170))
  return back.lon > -180 && back.lon <= 180 && approx(back.lon, 170, 1e-6)
})())
check('UV equirretangular: -180 e 180→0/1 (costura), 0→0.5; 90→0, -90→1', (() => {
  const a = lonLatToEquirectUv(90, -180)
  const b = lonLatToEquirectUv(0, 0)
  const c = lonLatToEquirectUv(-90, 180)
  const d = lonLatToEquirectUv(0, 179.9999)
  return approx(a.u, 0, 1e-9) && approx(a.v, 0, 1e-9)
    && approx(b.u, 0.5, 1e-9) && approx(b.v, 0.5, 1e-9)
    && approx(c.v, 1, 1e-9) && (approx(c.u, 0, 1e-9) || approx(c.u, 1, 1e-9))
    && d.u > 0.999
})())
check('UV volta para lon/lat (com wrap de u)', (() => {
  const p = equirectUvToLonLat(0.25, 0.3)
  const q = equirectUvToLonLat(1.25, 0.3)
  return approx(p.lon, -90, 1e-9) && approx(p.lat, 36, 1e-9) && approx(q.lon, p.lon, 1e-9)
    && equirectUvToLonLat(-0.25, 1).lat === -90
})())
// O UV do equirretangular precisa bater com a linha/coluna da grade de clima:
// célula (i, j) tem centro u = (i+0.5)/720, v = (j+0.5)/360.
check('UV casa com os centros da grade 720×360', (() => {
  const idx = 12345
  const j = Math.floor(idx / 720)
  const i = idx - j * 720
  const lat = 90 - (j + 0.5) * 0.5
  const lon = -180 + (i + 0.5) * 0.5
  const uv = lonLatToEquirectUv(lat, lon)
  return approx(uv.u, (i + 0.5) / 720, 1e-9) && approx(uv.v, (j + 0.5) / 360, 1e-9)
})())

console.log('Raios das camadas vs. relevo exagerado')
const zooms = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 12]
check('relevo visual = elevação × exagero do zoom', zooms.every(z => approx(
  terrainVisualMeters(1200, z), 1200 * reliefExaggerationForZoom(z), 1e-6
)))
check('nuvem baixa nunca fica abaixo do terreno visual', zooms.every(z => {
  for (const h of [0, 200, 800, 1640]) {
    const rLow = lowCloudShellRadius(h, z)
    const rTerrain = 1 + terrainVisualMeters(h, z) / ATLAS_CLIMATE_EARTH_RADIUS
    if (rLow <= rTerrain) return false
  }
  return true
}))
check('base da nuvem baixa respeita o NCL no nível do mar', zooms.every(z => approx(
  lowCloudShellRadius(0, z),
  1 + Math.max(ATLAS_ATMOSPHERE_DEFAULTS.cloudBaseM, ATLAS_ATMOSPHERE_DEFAULTS.cloudClearanceM) * reliefExaggerationForZoom(z) / ATLAS_CLIMATE_EARTH_RADIUS,
  1e-12
)))
check('folga da nuvem baixa cresce com o relevo local', (() => {
  const gapFlat = lowCloudShellRadius(0, 5) - 1
  const gapHill = lowCloudShellRadius(1640, 5)
  const terrainHill = terrainVisualMeters(1640, 5) / ATLAS_CLIMATE_EARTH_RADIUS
  return gapHill > terrainHill + 0.005 && gapFlat < gapHill
})())
check('chuva fica entre o terreno e a nuvem baixa', zooms.every(z => {
  for (const h of [0, 600, 1640]) {
    const rRain = rainShellRadius(h, z)
    const rLow = lowCloudShellRadius(h, z)
    const rTerrain = 1 + terrainVisualMeters(h, z) / ATLAS_CLIMATE_EARTH_RADIUS
    if (!(rRain > rTerrain && rRain < rLow)) return false
  }
  return true
}))
check('nuvem alta fica acima da nuvem baixa mais alta e do piso mínimo', zooms.every(z => {
  const rHigh = highCloudShellRadius(z)
  const topLow = lowCloudShellRadius(1640, z)
  const floor = 1 + ATLAS_ATMOSPHERE_DEFAULTS.highCloudMinAltitudeM / ATLAS_CLIMATE_EARTH_RADIUS
  return rHigh > topLow && rHigh >= floor
}))
check('setas de vento ficam acima das nuvens altas', zooms.every(z => windArrowsShellRadius(z) > highCloudShellRadius(z)))
check('raios crescem com o zoom (exagero do relevo)', reliefExaggerationForZoom(0) < reliefExaggerationForZoom(3)
  && reliefExaggerationForZoom(3) <= reliefExaggerationForZoom(8)
  && lowCloudShellRadius(800, 0) < lowCloudShellRadius(800, 8))
check('todos os degraus de exagero conhecidos', ATLAS_RELIEF_EXAGGERATION_STEPS.every(step => step.exaggeration > 0
  && Number.isFinite(reliefExaggerationForZoom(step.maxZoom))))

console.log('Densidades visuais')
check('smoothstep com bordas e meio', smoothstep(0, 1, -1) === 0 && smoothstep(0, 1, 2) === 1
  && approx(smoothstep(0, 1, 0.5), 0.5, 1e-9) && smoothstep(2, 2, 2) === 1 && smoothstep(2, 2, 1) === 0)
check('cloudDensity: zero até o limiar, um no topo, monotônica', (() => {
  const cfg = { threshold: 0.25, softness: 0.5, scaleMm: 1 }
  if (cloudDensity(-1, cfg) !== 0 || cloudDensity(0.2, cfg) !== 0) return false
  if (cloudDensity(0.25, cfg) !== 0 || cloudDensity(0.8, cfg) !== 1 || cloudDensity(5, cfg) !== 1) return false
  let prev = 0
  for (let mm = 0.2; mm <= 1; mm += 0.05) {
    const d = cloudDensity(mm, cfg)
    if (d < prev || d > 1) return false
    prev = d
  }
  return true
})())
check('nuvem baixa calibrada nos quartis do spin-up', (() => {
  const p50 = lowCloudDensity(0.44)
  const p90 = lowCloudDensity(0.56)
  const p99 = lowCloudDensity(0.72)
  const max = lowCloudDensity(2.68)
  return p50 > 0.15 && p50 < 0.5 && p90 > p50 && p90 < 0.8 && p99 > 0.65 && p99 <= 1 && max === 1
})(), `p50 ${lowCloudDensity(0.44).toFixed(2)}, p90 ${lowCloudDensity(0.56).toFixed(2)}, p99 ${lowCloudDensity(0.72).toFixed(2)}`)
check('nuvem alta calibrada nos quartis do spin-up', (() => {
  const clear = highCloudDensity(0.08)
  const mid = highCloudDensity(0.8)
  const itcz = highCloudDensity(3.2)
  return clear === 0 && mid > 0.15 && mid < 0.6 && itcz > 0.95 && highCloudDensity(4.6) === 1
})(), `0,8 mm → ${highCloudDensity(0.8).toFixed(2)}; 3,2 mm → ${highCloudDensity(3.2).toFixed(2)}`)
check('chuva calibrada na faixa do estado (0,04–0,2 mm)', (() => {
  return rainOpacity(0) === 0 && rainOpacity(0.02) < 0.1
    && rainOpacity(0.04) > 0.25 && rainOpacity(0.04) < 0.7
    && rainOpacity(0.08) > rainOpacity(0.04) && rainOpacity(0.08) > 0.85
    && rainOpacity(0.2) === 1 && rainOpacity(5) === 1
})(), `0,04 mm → ${rainOpacity(0.04).toFixed(2)}; 0,08 mm → ${rainOpacity(0.08).toFixed(2)}`)
check('valores inválidos não geram NaN nas densidades', [cloudDensity(NaN), lowCloudDensity(undefined), highCloudDensity(-3), rainOpacity(Infinity)]
  .every(v => Number.isFinite(v) && v >= 0 && v <= 1))

console.log('Texturas RGBA8 e overlay climático')
const nTex = 4
const texState = {
  vapor: new Float32Array(nTex),
  cloudLow: Float32Array.from([0, 0.44, 2.68, NaN]),
  cloudHigh: Float32Array.from([0, 0.8, 5.32, -1]),
  rain: Float32Array.from([0, 0.04, 0.2, NaN]),
  soil: new Float32Array(nTex),
}
const texElev = Float32Array.from([0, 500, 2000, 4000])
const fieldTex = encodeAtlasFieldTexture(texState, texElev)
check('textura de campos: 4 bytes/célula e canais R/G/B/A', fieldTex.length === nTex * 4
  && fieldTex[0] === 0 && fieldTex[1] === 0 && fieldTex[4] === 64 && fieldTex[6] === 1
  && fieldTex[8] === 255 && fieldTex[10] === 5 && fieldTex[12] === 255
  && fieldTex[3] === 0 && fieldTex[7] === 20 && fieldTex[11] === 133)
check('textura de campos satura e nunca produz NaN', (() => {
  for (const v of fieldTex) if (!Number.isFinite(v) || v < 0 || v > 255) return false
  return fieldTex[13] === 0 && fieldTex[14] === 0 && fieldTex[15] === 0
})())
check('faixa da textura cobre a quantização das nuvens e chuva', approx(ATLAS_FIELD_TEXTURE_RANGE.cloudMm, 255 / 25, 1e-5)
  && approx(ATLAS_FIELD_TEXTURE_RANGE.rainMm, 255 / 25, 1e-5) && ATLAS_FIELD_TEXTURE_RANGE.elevationM >= 1640)
const windTex = encodeAtlasWindTexture(Float32Array.from([0, 24, -24, 6]), Float32Array.from([0, 0, 0, 8]))
check('textura de vento: u/v em ±24 m/s e velocidade em B', windTex.length === 16
  && windTex[0] === 128 && windTex[1] === 128 && windTex[2] === 0 && windTex[3] === 255
  && windTex[4] === 255 && windTex[8] === 0
  && windTex[14] > 0 && windTex[14] <= 255
  && approx(((windTex[0] / 255) - 0.5) * 2 * ATLAS_WIND_TEXTURE_RANGE, 0, 0.1)
  && approx(((windTex[4] / 255) - 0.5) * 2 * ATLAS_WIND_TEXTURE_RANGE, ATLAS_WIND_TEXTURE_RANGE, 0.3))
check('textura de vento satura valores extremos', (() => {
  const t = encodeAtlasWindTexture(Float32Array.from([100, -100, NaN]), Float32Array.from([-100, 100, 0]))
  return t[0] === 255 && t[1] === 0 && t[4] === 0 && t[5] === 255 && t[8] === 128 && t[9] === 128 && t[2] === 255
})())
check('overlay: árido, semiárido e úmido em famílias de cor distintas', (() => {
  const arid = climateOverlayRgba(120, 0.1)
  const semi = climateOverlayRgba(500, 0.4)
  const wetGreen = climateOverlayRgba(900, 0.75)
  const wetBlue = climateOverlayRgba(2600, 1.4)
  const allValid = [arid, semi, wetGreen, wetBlue].every(c => c.length === 4 && c.every(v => Number.isInteger(v) && v >= 0 && v <= 255))
  return allValid && arid[0] > arid[2] && arid[3] > 100
    && semi[0] > semi[2] && semi[1] > arid[1]
    && wetGreen[1] > wetGreen[0] && wetBlue[2] > wetGreen[2] && wetBlue[2] > wetBlue[0]
    && wetBlue[3] > arid[3]
})())
check('overlay lida com valores inválidos sem NaN', climateOverlayRgba(NaN, undefined).every(v => Number.isInteger(v) && v >= 0 && v <= 255))
check('textura de clima repete climateOverlayRgba por célula', (() => {
  const climate = {
    precipAnnual: Float32Array.from([100, 900, 2600, 0]),
    aridity: Float32Array.from([0.05, 0.9, 1.5, 0.4]),
    coverLow: new Float32Array(4),
    coverHigh: new Float32Array(4),
  }
  const tex = encodeAtlasClimateTexture(climate)
  for (let i = 0; i < 4; i += 1) {
    const expected = climateOverlayRgba(climate.precipAnnual[i], climate.aridity[i])
    for (let c = 0; c < 4; c += 1) if (tex[i * 4 + c] !== expected[c]) return false
  }
  return tex.length === 16
})())

console.log('Scattering atmosférico')
check('fase de Rayleigh simétrica entre 0,75 e 1,5', approx(rayleighPhase(0.3), rayleighPhase(-0.3), 1e-9)
  && rayleighPhase(1) > rayleighPhase(0) && rayleighPhase(0) === 0.75 && rayleighPhase(1) === 1.5
  && rayleighPhase(5) === 1.5)
check('Mie direcional: pico à frente, mínimo atrás, em 0..1', mieForwardScatter(1) > 0.8 && mieForwardScatter(0) < 0.15
  && mieForwardScatter(1) > mieForwardScatter(0.5) && mieForwardScatter(-1) <= 0.02
  && [mieForwardScatter(NaN), mieForwardScatter(9), mieForwardScatter(-9)].every(v => v >= 0 && v <= 1 && Number.isFinite(v)))
check('scattering maior na borda (limb) que no centro', (() => {
  const limb = atmosphereScattering({ ndl: 0.5, nz: 0.1 })
  const center = atmosphereScattering({ ndl: 0.5, nz: 0.95 })
  return limb.rayleigh > center.rayleigh * 2 && limb.total > center.total
})())
check('scattering maior no lado do dia que no da noite', (() => {
  const day = atmosphereScattering({ ndl: 0.9, nz: 0.5 })
  const night = atmosphereScattering({ ndl: -0.8, nz: 0.5 })
  return day.rayleigh > night.rayleigh && day.mie > night.mie && day.total > night.total
})())
check('total = rayleigh + mie, finito e não negativo fora da faixa', (() => {
  const s = atmosphereScattering({ ndl: 4, nz: -2 })
  return approx(s.total, s.rayleigh + s.mie, 1e-12) && s.rayleigh > 0 && s.mie >= 0 && s.total < 2
    && [atmosphereScattering().total, atmosphereScattering({ ndl: NaN, nz: NaN }).total].every(Number.isFinite)
})())

console.log('Setas de vento')
check('espaçamento diminui com o zoom', (() => {
  let prev = Infinity
  for (const z of [0, 1, 2, 3, 4, 5, 6, 9]) {
    const s = windArrowSpacingDeg(z)
    if (!(s > 0) || s > prev) return false
    prev = s
  }
  return prev < windArrowSpacingDeg(0) / 4
})())
const ptsLow = windArrowPoints(0)
const ptsHigh = windArrowPoints(6)
check('pontos de setas: mais densos no zoom alto, latitudes limitadas e longitude normalizada', (() => {
  if (!(ptsHigh.length > ptsLow.length * 10)) return false
  for (const p of [...ptsLow, ...ptsHigh]) {
    if (p.lat > 78 || p.lat < -78 || p.lon < -180 || p.lon >= 180) return false
  }
  const keys = new Set(ptsLow.map(p => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`))
  return keys.size === ptsLow.length
})())
check('força da seta cresce com o vento e fica em 0,45..1,25', windArrowStrength(0) === 0.45
  && windArrowStrength(8) > windArrowStrength(2) && windArrowStrength(100) === 1.25 && windArrowStrength(-5) === 0.45)
check('base tangente ortonormal orientada por u (leste) e v (norte)', (() => {
  const f0 = windArrowFrame(0, 0, 1, 0)
  const f1 = windArrowFrame(0, 0, 0, 1)
  const fDiag = windArrowFrame(-30, 122, 3, 4)
  const frames = [f0, f1, fDiag]
  for (const f of frames) {
    if (!approx(norm(f.origin), 1, 1e-9) || !approx(norm(f.axis), 1, 1e-9) || !approx(norm(f.side), 1, 1e-9)) return false
    if (Math.abs(dot(f.origin, f.axis)) > 1e-9 || Math.abs(dot(f.origin, f.side)) > 1e-9 || Math.abs(dot(f.axis, f.side)) > 1e-9) return false
  }
  const len = Math.hypot(3, 4)
  const lat = -30 * Math.PI / 180
  const lon = 122 * Math.PI / 180
  const east = [Math.cos(lon), 0, -Math.sin(lon)]
  const north = [-Math.sin(lat) * Math.sin(lon), Math.cos(lat), -Math.sin(lat) * Math.cos(lon)]
  return closeVec(f0.axis, [1, 0, 0], 1e-9) && closeVec(f1.axis, [0, 1, 0], 1e-9)
    && approx(dot(fDiag.axis, east), 3 / len, 1e-9) && approx(dot(fDiag.axis, north), 4 / len, 1e-9)
})())
check('vento nulo devolve base válida', (() => {
  const f = windArrowFrame(10, -20, 0, 0)
  return approx(norm(f.axis), 1, 1e-9) && approx(norm(f.side), 1, 1e-9) && Math.abs(dot(f.origin, f.axis)) < 1e-9
})())

console.log('Formatação')
check('formatação pt-BR de chuva, percentual e vento', formatPrecipAnnual(598.4) === '598 mm/ano'
  && /1[.\u00a0]?925 mm\/ano/.test(formatPrecipAnnual(1925)) && formatPrecipAnnual(-5) === '0 mm/ano'
  && formatPercent(0.264) === '26%' && formatPercent(4) === '100%'
  && formatWindSpeed(5.17) === '5,2 m/s' && formatWindSpeed(-1) === '0,0 m/s')
check('textura de campos aceita estado ausente sem quebrar', (() => {
  const tex = encodeAtlasFieldTexture({ cloudLow: new Float32Array(2), cloudHigh: new Float32Array(2), rain: new Float32Array(2), vapor: new Float32Array(2) }, null)
  return tex.length === 8 && tex.every(v => v === 0)
})())
check('módulo não depende de DOM/WebGL', ATLAS_CLIMATE_CELL_COUNT === 259200
  && typeof globalThis.document === 'undefined')

console.log(failures === 0 ? '\nTodos os testes de atmosfera passaram.' : `\n${failures} falha(s) nos testes de atmosfera.`)
process.exit(failures === 0 ? 0 : 1)
