// ─── Relevo 3D do Atlas (MapLibre, terreno nativo) ──────────────────────────
// Quando a camada "Relevo 3D" está ativa, o globo ganha uma fonte `raster-dem`
// (tiles Terrain-RGB gerados por scripts/prepare-atlas-relief.mjs) e o
// MapLibre desloca o terreno com `setTerrain`. A cor vem de `color-relief`
// com as 10 faixas exatas da rampa e o volume de um `hillshade` preso ao
// viewport, na mesma direção da luz de atlas-lighting.
//
// São usadas duas fontes apontando para os mesmos tiles: uma só para o
// terreno e outra para cor/sombra, como o MapLibre recomenda para não
// conflitar o preparo da textura DEM. O cache HTTP evita baixar duas vezes.

import {
  ATLAS_RELIEF_DEM_URL, ATLAS_RELIEF_DEM_TILE_SIZE,
  ATLAS_RELIEF_DEM_MIN_ZOOM, ATLAS_RELIEF_DEM_MAX_ZOOM,
  ATLAS_RELIEF_EXAGGERATION, buildReliefColorReliefExpression,
  buildReliefHillshadePaint,
} from '../../shared/atlasRelief.js'

export const ATLAS_RELIEF_SOURCE_PREFIX = 'atlas-relief-dem-'
export const ATLAS_RELIEF_TERRAIN_SOURCE_ID = `${ATLAS_RELIEF_SOURCE_PREFIX}terrain`
export const ATLAS_RELIEF_COLOR_SOURCE_ID = `${ATLAS_RELIEF_SOURCE_PREFIX}color`
export const ATLAS_RELIEF_COLOR_LAYER_ID = 'atlas-relief-color'
export const ATLAS_RELIEF_SHADE_LAYER_ID = 'atlas-relief-shade'
export const ATLAS_RELIEF_LAYER_IDS = Object.freeze([
  ATLAS_RELIEF_COLOR_LAYER_ID,
  ATLAS_RELIEF_SHADE_LAYER_ID,
])

export function reliefDemSourceSpec() {
  return {
    type: 'raster-dem',
    tiles: [ATLAS_RELIEF_DEM_URL],
    tileSize: ATLAS_RELIEF_DEM_TILE_SIZE,
    encoding: 'mapbox',
    minzoom: ATLAS_RELIEF_DEM_MIN_ZOOM,
    maxzoom: ATLAS_RELIEF_DEM_MAX_ZOOM,
  }
}

export function reliefColorLayerSpec(opacity = 1) {
  return {
    id: ATLAS_RELIEF_COLOR_LAYER_ID,
    type: 'color-relief',
    source: ATLAS_RELIEF_COLOR_SOURCE_ID,
    paint: {
      'color-relief-color': buildReliefColorReliefExpression(),
      'color-relief-opacity': Math.max(0, Math.min(1, Number(opacity) || 0)),
      'resampling': 'linear',
    },
  }
}

export function reliefShadeLayerSpec(opacity = 1) {
  return {
    id: ATLAS_RELIEF_SHADE_LAYER_ID,
    type: 'hillshade',
    source: ATLAS_RELIEF_COLOR_SOURCE_ID,
    paint: buildReliefHillshadePaint(opacity),
  }
}

export function reliefTerrainSpec() {
  return { source: ATLAS_RELIEF_TERRAIN_SOURCE_ID, exaggeration: ATLAS_RELIEF_EXAGGERATION }
}

// O terreno nativo exige WebGL2. Em navegadores sem WebGL2 a camada 3D cai
// para a imagem plana de reserva.
export function supportsReliefTerrain(map) {
  try {
    const canvas = map?.getCanvas?.()
    if (!canvas?.getContext) return false
    return !!canvas.getContext('webgl2')
  } catch {
    return false
  }
}

export function isAtlasReliefStackLayerId(id) {
  return ATLAS_RELIEF_LAYER_IDS.includes(id)
}

// Cria (se faltar) fontes, camadas e terreno do relevo 3D. A ordem das camadas
// é ajustada depois por syncAtlasLayers, junto com as demais camadas.
export function ensureAtlasReliefTerrain(map, { opacity = 1, beforeId } = {}) {
  if (!map) return false
  for (const sourceId of [ATLAS_RELIEF_TERRAIN_SOURCE_ID, ATLAS_RELIEF_COLOR_SOURCE_ID]) {
    if (!map.getSource(sourceId)) map.addSource(sourceId, reliefDemSourceSpec())
  }
  if (!map.getLayer(ATLAS_RELIEF_COLOR_LAYER_ID)) {
    map.addLayer(reliefColorLayerSpec(opacity), beforeId)
  }
  if (!map.getLayer(ATLAS_RELIEF_SHADE_LAYER_ID)) {
    map.addLayer(reliefShadeLayerSpec(opacity), beforeId)
  }
  updateAtlasReliefOpacity(map, opacity)
  const terrain = map.getTerrain?.()
  const target = reliefTerrainSpec()
  if (terrain?.source !== target.source || terrain?.exaggeration !== target.exaggeration) {
    map.setTerrain(target)
  }
  return true
}

export function updateAtlasReliefOpacity(map, opacity) {
  if (!map) return
  const value = Math.max(0, Math.min(1, Number(opacity) || 0))
  if (map.getLayer(ATLAS_RELIEF_COLOR_LAYER_ID)) {
    map.setPaintProperty(ATLAS_RELIEF_COLOR_LAYER_ID, 'color-relief-opacity', value)
  }
  if (map.getLayer(ATLAS_RELIEF_SHADE_LAYER_ID)) {
    const paint = buildReliefHillshadePaint(value)
    for (const [property, color] of Object.entries(paint)) {
      map.setPaintProperty(ATLAS_RELIEF_SHADE_LAYER_ID, property, color)
    }
  }
}

// Remove terreno, camadas e fontes do relevo 3D. O terreno precisa sair antes
// das fontes para o MapLibre não reclamar de fonte em uso.
export function removeAtlasReliefTerrain(map) {
  if (!map) return
  const terrain = map.getTerrain?.()
  if (terrain?.source === ATLAS_RELIEF_TERRAIN_SOURCE_ID) map.setTerrain(null)
  for (const layerId of [...ATLAS_RELIEF_LAYER_IDS].reverse()) {
    if (map.getLayer(layerId)) map.removeLayer(layerId)
  }
  for (const sourceId of [ATLAS_RELIEF_COLOR_SOURCE_ID, ATLAS_RELIEF_TERRAIN_SOURCE_ID]) {
    if (map.getSource(sourceId)) map.removeSource(sourceId)
  }
}

export function hasAtlasReliefTerrain(map) {
  return !!(map?.getLayer?.(ATLAS_RELIEF_COLOR_LAYER_ID) && map?.getLayer?.(ATLAS_RELIEF_SHADE_LAYER_ID))
}
