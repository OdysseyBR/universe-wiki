// ─── Relevo 3D do Atlas (módulo PURO) ───────────────────────────────────────
// Fonte única para a rampa hipsométrica, as alturas das faixas, a codificação
// Terrain-RGB dos tiles DEM e o estilo das camadas nativas do MapLibre.
// Usado pelo site (src/lib/atlasRelief.js) e pelo gerador de tiles
// (scripts/prepare-atlas-relief.mjs). Sem React/Firebase/DOM.

// Rampa exata pedida para o relevo, do mais baixo ao mais alto.
export const ATLAS_RELIEF_PALETTE = Object.freeze([
  '#B1FF82', '#FEF381', '#FFD85F', '#FFB631', '#FD8025',
  '#D96C2C', '#A65432', '#734124', '#42281A', '#191A1A',
])

// Elevação nominal (em metros) de cada faixa no DEM. A primeira faixa fica
// quase no nível do globo; o topo chega a ~1.640 m. O oceano é codificado
// como 0 m e fica transparente na rampa.
export const ATLAS_RELIEF_BAND_ELEVATIONS = Object.freeze([
  40, 130, 240, 370, 520, 690, 880, 1100, 1350, 1640,
])

// Abaixo deste valor (metros) a rampa é totalmente transparente: separa o
// oceano (0 m) da terra mais baixa (a partir de 40 m, após a suavização).
export const ATLAS_RELIEF_OCEAN_CUTOFF = 20

// Limiares de elevação entre as faixas: média entre as elevações nominais
// vizinhas. Servem tanto para a rampa quanto para conferir a classificação.
export const ATLAS_RELIEF_BAND_THRESHOLDS = Object.freeze(
  ATLAS_RELIEF_BAND_ELEVATIONS.slice(0, -1).map(
    (value, index) => (value + ATLAS_RELIEF_BAND_ELEVATIONS[index + 1]) / 2
  )
)

// Exagero do terreno no MapLibre: 1.640 m × 31 ≈ 50,8 km de pico, cerca de
// 0,8% do raio terrestre — marcado sem deformar o globo.
export const ATLAS_RELIEF_EXAGGERATION = 31

export const ATLAS_RELIEF_DEM_TILE_SIZE = 512
export const ATLAS_RELIEF_DEM_MIN_ZOOM = 0
export const ATLAS_RELIEF_DEM_MAX_ZOOM = 4
export const ATLAS_RELIEF_DEM_URL = '/atlas/relief-dem/{z}/{x}/{y}.webp'

// Ajustes do sombreamento (hillshade). Os alfas são multiplicados pela
// opacidade da camada para o relevo não ficar "fantasma" em opacidades baixas.
export const ATLAS_RELIEF_HILLSHADE = Object.freeze({
  exaggeration: 0.5,
  direction: 315, // noroeste, mesma luz superior-esquerda de atlas-lighting
  altitude: 48,
  anchor: 'viewport',
  shadowRgb: [8, 14, 24],
  shadowAlpha: 0.36,
  highlightRgb: [255, 248, 224],
  highlightAlpha: 0.22,
})

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

// Stops da rampa para `color-relief-color`. O MapLibre só aceita interpolação
// linear; para obter faixas nítidas com as cores exatas, cada limiar recebe um
// stop com a cor anterior 0,05 m antes e outro com a nova cor no limiar.
export function buildReliefColorReliefStops() {
  const stops = []
  const push = (elevation, color) => {
    stops.push(elevation, color)
  }
  push(0, TRANSPARENT)
  push(ATLAS_RELIEF_OCEAN_CUTOFF - 0.05, TRANSPARENT)
  push(ATLAS_RELIEF_OCEAN_CUTOFF, ATLAS_RELIEF_PALETTE[0])
  for (let index = 0; index < ATLAS_RELIEF_BAND_THRESHOLDS.length; index += 1) {
    const threshold = ATLAS_RELIEF_BAND_THRESHOLDS[index]
    push(threshold - 0.05, ATLAS_RELIEF_PALETTE[index])
    push(threshold, ATLAS_RELIEF_PALETTE[index + 1])
  }
  push(2200, ATLAS_RELIEF_PALETTE[ATLAS_RELIEF_PALETTE.length - 1])
  return stops
}

export function buildReliefColorReliefExpression() {
  return ['interpolate', ['linear'], ['elevation'], ...buildReliefColorReliefStops()]
}

function hexToRgb(hex) {
  const value = String(hex || '').replace('#', '')
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

export function rgbaColor(rgb, alpha) {
  const [r, g, b] = rgb
  const a = Math.max(0, Math.min(1, Number(alpha)))
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`
}

// Cores do hillshade com alfa proporcional à opacidade da camada.
export function buildReliefHillshadePaint(opacity = 1) {
  const value = Math.max(0, Math.min(1, Number(opacity)))
  const config = ATLAS_RELIEF_HILLSHADE
  return {
    'hillshade-exaggeration': config.exaggeration,
    'hillshade-illumination-direction': config.direction,
    'hillshade-illumination-altitude': config.altitude,
    'hillshade-illumination-anchor': config.anchor,
    'hillshade-shadow-color': rgbaColor(config.shadowRgb, config.shadowAlpha * value),
    'hillshade-highlight-color': rgbaColor(config.highlightRgb, config.highlightAlpha * value),
    'hillshade-accent-color': 'rgba(0, 0, 0, 0)',
  }
}

export function bandForReliefElevation(elevation) {
  if (!(elevation >= ATLAS_RELIEF_OCEAN_CUTOFF)) return -1
  let band = 0
  for (let index = 0; index < ATLAS_RELIEF_BAND_THRESHOLDS.length; index += 1) {
    if (elevation >= ATLAS_RELIEF_BAND_THRESHOLDS[index]) band = index + 1
    else break
  }
  return band
}

// ─── Codificação Terrain-RGB (Mapbox) ───────────────────────────────────────
// elevation = -10000 + (R·65536 + G·256 + B) · 0,1 (metros).

const TERRAIN_RGB_OFFSET = 10000
const TERRAIN_RGB_SCALE = 10
const TERRAIN_RGB_MAX = 0xffffff

export function encodeTerrainRgb(elevation) {
  const value = Math.max(
    0,
    Math.min(TERRAIN_RGB_MAX, Math.round((Number(elevation) + TERRAIN_RGB_OFFSET) * TERRAIN_RGB_SCALE))
  )
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

export function decodeTerrainRgb(r, g, b) {
  return -TERRAIN_RGB_OFFSET + (r * 65536 + g * 256 + b) / TERRAIN_RGB_SCALE
}

export function paletteRgb() {
  return ATLAS_RELIEF_PALETTE.map(hexToRgb)
}
