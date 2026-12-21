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

// Elevação nominal (em metros) de cada faixa: referência dos limiares e teto
// do relevo. O perfil contínuo do gerador ocupa os intervalos entre limiares;
// o topo da última faixa chega a ~1.640 m nominais.
export const ATLAS_RELIEF_BAND_ELEVATIONS = Object.freeze([
  40, 130, 240, 370, 520, 690, 880, 1100, 1350, 1640,
])

// Abaixo deste valor nominal (metros) a rampa é totalmente transparente e o
// relevo fica no nível do mar (0 m). A primeira faixa começa logo acima, com
// uma rampa suave a partir da costa (sem degrau alto no litoral).
export const ATLAS_RELIEF_OCEAN_CUTOFF = 0.4

// Folga (metros nominais) entre o perfil contínuo e os limiares das faixas:
// garante que nenhum pixel cruze a fronteira da sua faixa depois de arredondar
// a codificação Terrain-RGB (passo de 0,1 m).
export const ATLAS_RELIEF_BAND_MARGIN = 0.25

// Limiares nominais de elevação entre as faixas: média entre as elevações
// nominais vizinhas. Servem para a rampa, para o gerador e para conferir a
// classificação.
export const ATLAS_RELIEF_BAND_THRESHOLDS = Object.freeze(
  ATLAS_RELIEF_BAND_ELEVATIONS.slice(0, -1).map(
    (value, index) => (value + ATLAS_RELIEF_BAND_ELEVATIONS[index + 1]) / 2
  )
)

// Escala das alturas gravadas nos tiles DEM. O terreno é multiplicado por ela
// e o exagero do `setTerrain` é dividido por ela (o relevo visual final não
// muda), mas o `hillshade` nativo lê as alturas cruas do DEM: sem essa escala,
// o sombreamento ficaria fraco numa escala continental. A calibração contra
// o método `standard` do MapLibre indicou ~32× para volume natural (o
// heightmap contínuo tem gradientes finos de 1 px, metade da prévia em grade).
export const ATLAS_RELIEF_HEIGHT_SCALE = 32

export function reliefDemElevation(nominal) {
  return Number(nominal) * ATLAS_RELIEF_HEIGHT_SCALE
}

export function reliefNominalElevation(dem) {
  return Number(dem) / ATLAS_RELIEF_HEIGHT_SCALE
}

// Exagero visual (em relação às alturas nominais) por faixa de zoom, aplicado
// só quando o zoom cruza uma fronteira. Globo (≤2) usa 40×; zoom local (4–7)
// usa 140–160×. No MapLibre o valor é dividido por ATLAS_RELIEF_HEIGHT_SCALE.
export const ATLAS_RELIEF_EXAGGERATION_STEPS = Object.freeze([
  Object.freeze({ maxZoom: 2, exaggeration: 40 }),
  Object.freeze({ maxZoom: 3, exaggeration: 75 }),
  Object.freeze({ maxZoom: 3.75, exaggeration: 115 }),
  Object.freeze({ maxZoom: 5.25, exaggeration: 140 }),
  Object.freeze({ maxZoom: 6.25, exaggeration: 150 }),
  Object.freeze({ maxZoom: Infinity, exaggeration: 160 }),
])

export function reliefExaggerationForZoom(zoom) {
  const value = Number(zoom)
  if (!Number.isFinite(value)) return ATLAS_RELIEF_EXAGGERATION_STEPS[0].exaggeration
  for (const step of ATLAS_RELIEF_EXAGGERATION_STEPS) {
    if (value <= step.maxZoom) return step.exaggeration
  }
  return ATLAS_RELIEF_EXAGGERATION_STEPS[ATLAS_RELIEF_EXAGGERATION_STEPS.length - 1].exaggeration
}

export function reliefTerrainExaggerationForZoom(zoom) {
  return reliefExaggerationForZoom(zoom) / ATLAS_RELIEF_HEIGHT_SCALE
}

export const ATLAS_RELIEF_DEM_TILE_SIZE = 512
export const ATLAS_RELIEF_DEM_MIN_ZOOM = 0
export const ATLAS_RELIEF_DEM_MAX_ZOOM = 4
export const ATLAS_RELIEF_DEM_URL = '/atlas/relief-dem/{z}/{x}/{y}.webp'

// Ajustes do sombreamento (hillshade) para o heightmap contínuo. O método
// padrão do MapLibre (standard) molda a inclinação pela curva de `exaggeration`
// sem multiplicar a derivada; com as alturas já ampliadas por
// ATLAS_RELIEF_HEIGHT_SCALE, 1 dá sombreamento marcado e natural. Os alfas
// são multiplicados pela opacidade da camada.
export const ATLAS_RELIEF_HILLSHADE = Object.freeze({
  exaggeration: 1,
  direction: 315, // noroeste, mesma luz superior-esquerda de atlas-lighting
  altitude: 38,
  anchor: 'viewport',
  shadowRgb: [8, 14, 24],
  shadowAlpha: 0.55,
  highlightRgb: [255, 248, 224],
  highlightAlpha: 0.32,
})

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

// Folga (metros codificados no DEM) entre a cor anterior e a nova no limiar.
// Precisa passar de 0,1 m (resolução do Terrain-RGB) para os dois stops
// sobreviverem ao arredondamento; na prática a troca de faixa fica nítida.
export const ATLAS_RELIEF_DEM_STOP_GAP = 0.2

// Stops da rampa para `color-relief-color`, no domínio de elevação do DEM
// (metros nominais × ATLAS_RELIEF_HEIGHT_SCALE). O MapLibre só aceita
// interpolação linear; cada limiar recebe a cor anterior logo antes (0,2 m
// codificado) e a nova cor exatamente no limiar.
export function buildReliefColorReliefStops() {
  const stops = []
  const push = (elevation, color) => {
    stops.push(elevation, color)
  }
  const gap = ATLAS_RELIEF_DEM_STOP_GAP
  const cutoff = reliefDemElevation(ATLAS_RELIEF_OCEAN_CUTOFF)
  push(0, TRANSPARENT)
  push(cutoff - gap, TRANSPARENT)
  push(cutoff, ATLAS_RELIEF_PALETTE[0])
  for (let index = 0; index < ATLAS_RELIEF_BAND_THRESHOLDS.length; index += 1) {
    const threshold = reliefDemElevation(ATLAS_RELIEF_BAND_THRESHOLDS[index])
    push(threshold - gap, ATLAS_RELIEF_PALETTE[index])
    push(threshold, ATLAS_RELIEF_PALETTE[index + 1])
  }
  push(reliefDemElevation(2200), ATLAS_RELIEF_PALETTE[ATLAS_RELIEF_PALETTE.length - 1])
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

// Faixa (0–9) de uma elevação nominal em metros; -1 para oceano/transparente.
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
// elevation = -10000 + (R·65536 + G·256 + B) · 0,1 (metros do DEM, já
// multiplicados por ATLAS_RELIEF_HEIGHT_SCALE quando forem alturas nominais).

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
