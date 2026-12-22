// ─── Globo do Atlas (MapLibre) ──────────────────────────────────────────────
// Cria o mapa com a textura Mercator de Valenmor, os pinos e os textos do
// mapa (labels) em HTML. Usado pela página pública /atlas e pelo editor
// /manage-atlas.

import { Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  MERCATOR_MAX_LAT, getPlaceType, getLabelSize, getLabelColor, normalizeLon,
  ATLAS_MIN_ZOOM, ATLAS_INITIAL_ZOOM, ATLAS_MAX_ZOOM,
} from '../../shared/geo'
import {
  resolvePinMinZoom, resolveLabelMinZoom, getPinPriority, getLabelPriority,
  resolveCollisions,
} from '../../shared/atlasLod'
import { isRelief3DLayer, resolveLayerOpacity, sortLayers } from '../../shared/atlasLayers'
import {
  ATLAS_LIGHTING_LAYER_ID, ATLAS_LIGHT_DIRECTION,
  createAtlasLightingLayer, mapLightPositionFor,
} from './atlasLighting'
import {
  ATLAS_RELIEF_LAYER_IDS, ATLAS_RELIEF_SOURCE_PREFIX,
  ensureAtlasReliefTerrain, removeAtlasReliefTerrain, supportsReliefTerrain,
  updateAtlasReliefTerrainExaggeration,
} from './atlasRelief'
import { ATLAS_ATMOSPHERE_LAYER_IDS } from '../../shared/atlasAtmosphere'

// O MapLibre descobre o worker pela URL do próprio módulo; com Vite (dev e
// build) o arquivo é empacotado em outro lugar, então apontamos explicitamente.
setWorkerUrl(workerUrl)

export const ATLAS_TEXTURE_URL = '/atlas/valenmor.webp'
export const ATLAS_PREVIEW_URL = '/atlas/valenmor-preview.webp'

// Ícones (lucide) em SVG inline: o pino é um elemento HTML, então não depende
// de sprite/glyph PBF do MapLibre e mantém o visual do site.
const ICONS = {
  Globe2:
    '<circle cx="12" cy="12" r="9"/><path d="M12 3a14.5 14.5 0 0 0 0 18 14.5 14.5 0 0 0 0-18"/><path d="M3 12h18"/>',
  Crown:
    '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.735H5.81a1 1 0 0 1-.957-.735L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  Building2:
    '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  Home:
    '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  Castle:
    '<path d="M22 20v-9H2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2Z"/><path d="M18 11V4H6v7"/><path d="M15 22v-4a3 3 0 0 0-6 0v4"/><path d="M22 11V9"/><path d="M2 11V9"/><path d="M6 4V2"/><path d="M18 4V2"/><path d="M10 4V2"/><path d="M14 4V2"/>',
  Trees:
    '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
  Mountain:
    '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  Waves:
    '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 1.3 0 1.9-.5 2.5-1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 1.3 0 1.9-.5 2.5-1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 1.3 0 1.9-.5 2.5-1"/>',
  Palmtree:
    '<path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4"/><path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3"/><path d="M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.42l.35.35 3.54-3.54c.5-.5.5-1.28 0-1.78L5.89 9.7Z"/><path d="M10 15v6"/><path d="M7 21h6"/>',
  Landmark:
    '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="m12 2 8 5H4z"/>',
  MapPin:
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
}

export function placeIconSvg(icon, size = 15) {
  const body = ICONS[icon] || ICONS.MapPin
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}

export function atlasStyle() {
  return {
    version: 8,
    sources: {
      valenmor: {
        type: 'image',
        url: ATLAS_TEXTURE_URL,
        coordinates: [
          [-180, MERCATOR_MAX_LAT],
          [180, MERCATOR_MAX_LAT],
          [180, -MERCATOR_MAX_LAT],
          [-180, -MERCATOR_MAX_LAT],
        ],
      },
    },
    layers: [
      {
        id: 'valenmor',
        type: 'raster',
        source: 'valenmor',
        paint: {
          'raster-opacity': 1,
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      },
    ],
    // O mesmo vetor de luz da camada `atlas-lighting`, preso à câmera
    // (`anchor: 'viewport'`), para a atmosfera brilhar no lado iluminado.
    light: {
      anchor: 'viewport',
      position: mapLightPositionFor(ATLAS_LIGHT_DIRECTION),
      color: '#ffffff',
      intensity: 0.5,
    },
    sky: {
      'sky-color': '#04070d',
      'horizon-color': '#0b1d2a',
      'fog-color': '#0b1d2a',
      'fog-ground-blend': 0.55,
      'horizon-fog-blend': 0.55,
      'sky-horizon-blend': 0.55,
      // A atmosfera nativa (sol/`sky`) fica desligada: o brilho de borda e a
      // sombra são desenhados pela camada `atlas-lighting`, presos à câmera.
      'atmosphere-blend': 0,
    },
    projection: { type: 'globe' },
  }
}

export function createAtlasMap(container, options = {}) {
  const map = new MapLibreMap({
    container,
    style: atlasStyle(),
    center: [0, 18],
    zoom: ATLAS_INITIAL_ZOOM,
    minZoom: ATLAS_MIN_ZOOM,
    maxZoom: ATLAS_MAX_ZOOM,
    attributionControl: false,
    // Câmera inclinável: botão direito/Ctrl + arrastar (dragRotate e
    // pitchWithRotate) e dois dedos no toque (touchPitch).
    dragRotate: true,
    pitchWithRotate: true,
    touchPitch: true,
    ...options,
  })
  // A iluminação entra assim que o estilo (e o canvas WebGL) está pronto.
  // Com estilo inline o `style.load` pode disparar já dentro do construtor,
  // então o `load` garante a camada; `style.load` cobre recarregamentos.
  const ensureLighting = () => {
    if (!map.getLayer(ATLAS_LIGHTING_LAYER_ID)) {
      map.addLayer(createAtlasLightingLayer())
    }
  }
  map.on('style.load', ensureLighting)
  map.on('load', ensureLighting)
  return map
}

// ─── Camadas de imagens sobre o globo ───────────────────────────────────────
// Cada camada ativa é uma fonte `image` (WebP Mercator 2:1 com transparência)
// exibida como raster logo acima da textura do planeta. Pinos e textos são
// marcadores HTML e continuam por cima. A ordem vem do campo `order`.

export const ATLAS_LAYER_SOURCE_PREFIX = 'atlas-layer-src-'
export const ATLAS_LAYER_LAYER_PREFIX = 'atlas-layer-'

const layerImageCache = new WeakMap()

function idsForLayer(id) {
  return {
    sourceId: `${ATLAS_LAYER_SOURCE_PREFIX}${id}`,
    layerId: `${ATLAS_LAYER_LAYER_PREFIX}${id}`,
  }
}

function imageCacheFor(map) {
  let cache = layerImageCache.get(map)
  if (!cache) {
    cache = new Map()
    layerImageCache.set(map, cache)
  }
  return cache
}

function toOpacityMap(opacities) {
  if (!opacities) return new Map()
  if (opacities instanceof Map) return opacities
  return new Map(Object.entries(opacities))
}

// Primeira camada de atmosfera presente no estilo (overlay → nuvens → setas).
// As camadas raster/relief entram abaixo dela para a atmosfera nunca cobrir
// o mapa nem ser coberta por uma camada de imagem nova.
function firstAtmosphereLayerId(map) {
  for (const layerId of ATLAS_ATMOSPHERE_LAYER_IDS) {
    if (map.getLayer(layerId)) return layerId
  }
  return null
}

// As camadas raster ficam sempre abaixo da iluminação (para receberem a mesma
// sombra do globo) e abaixo da atmosfera (nuvens/chuva/setas). Se nenhuma
// existir, entram no topo.
function beforeLightingId(map) {
  const atmosphereId = firstAtmosphereLayerId(map)
  if (atmosphereId) return atmosphereId
  return map.getLayer(ATLAS_LIGHTING_LAYER_ID) ? ATLAS_LIGHTING_LAYER_ID : undefined
}

function currentRasterLayerOrder(map) {
  const style = map.getStyle?.()
  return (style?.layers || [])
    .map(layer => layer?.id)
    .filter(id => typeof id === 'string' && id.startsWith(ATLAS_LAYER_LAYER_PREFIX))
    .map(id => id.slice(ATLAS_LAYER_LAYER_PREFIX.length))
}

// Pilha das camadas do atlas abaixo da iluminação e da atmosfera, incluindo o
// par color-relief/hillshade do relevo 3D quando presente.
function currentAtlasStack(map) {
  const reliefIds = new Set(ATLAS_RELIEF_LAYER_IDS)
  const style = map.getStyle?.()
  return (style?.layers || [])
    .map(layer => layer?.id)
    .filter(id => typeof id === 'string'
      && (id.startsWith(ATLAS_LAYER_LAYER_PREFIX) || reliefIds.has(id)))
}

// Falha de carregamento dos tiles DEM: o relevo 3D cai para a imagem plana de
// reserva pelo resto da sessão, sem quebrar o mapa.
const reliefStates = new WeakMap()
function reliefStateFor(map) {
  let state = reliefStates.get(map)
  if (!state) {
    state = { failed: false, listening: false, zoomListening: false, reliefActive: false, lastLayers: null, lastOptions: null }
    reliefStates.set(map, state)
  }
  return state
}

function ensureReliefErrorListener(map, state) {
  if (state.listening) return
  state.listening = true
  map.on('error', event => {
    const sourceId = event?.sourceId
    if (!sourceId || !String(sourceId).startsWith(ATLAS_RELIEF_SOURCE_PREFIX)) return
    if (state.failed) return
    state.failed = true
    console.warn(
      'Atlas: falha ao carregar os tiles do relevo 3D; usando a imagem plana.',
      event?.error?.message || event?.error || ''
    )
    const run = () => {
      if (!state.lastLayers) return
      syncAtlasLayers(map, state.lastLayers, state.lastOptions || {})
      map.triggerRepaint?.()
    }
    if (typeof queueMicrotask === 'function') queueMicrotask(run)
    else Promise.resolve().then(run)
  })
}

// O exagero do terreno sobe por faixa de zoom; só chama `setTerrain` quando o
// zoom cruza uma fronteira, para não recriar o terreno a cada quadro.
function ensureReliefZoomListener(map, state) {
  if (state.zoomListening) return
  state.zoomListening = true
  map.on('zoom', () => {
    if (!state.reliefActive) return
    updateAtlasReliefTerrainExaggeration(map, map.getZoom())
  })
}

// Reconcilia as camadas ativas com o mapa: adiciona/remove fontes e layers
// raster, ativa o terreno do relevo 3D quando aplicável, aplica opacidade e
// ordem. Pode ser chamado a cada mudança de estado.
export function syncAtlasLayers(map, layers = [], { activeIds = null, opacities = null } = {}) {
  if (!map) return
  const activeSet = activeIds == null
    ? new Set()
    : (activeIds instanceof Set ? activeIds : new Set(activeIds))
  const opacityMap = toOpacityMap(opacities)
  const cache = imageCacheFor(map)
  const layerList = layers || []
  const desired = sortLayers(layerList.filter(layer => layer?.id && activeSet.has(layer.id)))
  const state = reliefStateFor(map)
  state.lastLayers = [...layerList]
  state.lastOptions = { activeIds: new Set(activeSet), opacities: new Map(opacityMap) }

  // Só a camada 3D de maior ordem vira terreno; as demais (não deveria haver
  // mais de uma ativa) entram como imagem plana de reserva.
  const topRelief3D = [...desired].reverse().find(isRelief3DLayer) || null
  const reliefTarget = topRelief3D && !state.failed && supportsReliefTerrain(map) ? topRelief3D : null

  if (reliefTarget) {
    ensureReliefErrorListener(map, state)
    ensureReliefZoomListener(map, state)
    state.reliefActive = true
    ensureAtlasReliefTerrain(map, {
      opacity: resolveLayerOpacity(reliefTarget, opacityMap.get(reliefTarget.id)),
      beforeId: beforeLightingId(map),
      zoom: map.getZoom?.(),
    })
  } else {
    state.reliefActive = false
    removeAtlasReliefTerrain(map)
  }

  const rasterDesired = desired.filter(layer => {
    if (reliefTarget) return !isRelief3DLayer(layer)
    if (isRelief3DLayer(layer)) return layer.id === topRelief3D?.id
    return true
  })
  const desiredRasterIds = new Set(
    rasterDesired.filter(layer => String(layer.image || '').trim()).map(layer => layer.id)
  )

  // Remove camadas raster desativadas/excluídas (inclusive a reserva plana de
  // uma camada 3D que acabou de virar terreno).
  for (const id of currentRasterLayerOrder(map)) {
    if (desiredRasterIds.has(id)) continue
    const { sourceId, layerId } = idsForLayer(id)
    if (map.getLayer(layerId)) map.removeLayer(layerId)
    if (map.getSource(sourceId)) map.removeSource(sourceId)
    cache.delete(id)
  }

  // Adiciona/atualiza as camadas raster ativas.
  for (const layer of rasterDesired) {
    const { sourceId, layerId } = idsForLayer(layer.id)
    const image = String(layer.image || '').trim()
    if (!image) continue

    const cachedImage = cache.get(layer.id)
    if (map.getSource(sourceId) && cachedImage !== image) {
      if (map.getLayer(layerId)) map.removeLayer(layerId)
      map.removeSource(sourceId)
    }
    if (!map.getSource(sourceId)) {
      map.addSource(sourceId, {
        type: 'image',
        url: image,
        coordinates: [
          [-180, MERCATOR_MAX_LAT],
          [180, MERCATOR_MAX_LAT],
          [180, -MERCATOR_MAX_LAT],
          [-180, -MERCATOR_MAX_LAT],
        ],
      })
      cache.set(layer.id, image)
    }
    if (!map.getLayer(layerId)) {
      map.addLayer({
        id: layerId,
        type: 'raster',
        source: sourceId,
        paint: {
          'raster-opacity': resolveLayerOpacity(layer, opacityMap.get(layer.id)),
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      }, beforeLightingId(map))
    } else {
      map.setPaintProperty(layerId, 'raster-opacity', resolveLayerOpacity(layer, opacityMap.get(layer.id)))
    }
  }

  // Reordena só quando necessário (menor `order` embaixo, maior em cima). O
  // relevo 3D ocupa duas camadas na posição da camada 3D correspondente.
  const wantedStack = []
  for (const layer of desired) {
    if (reliefTarget && layer.id === reliefTarget.id) {
      for (const layerId of ATLAS_RELIEF_LAYER_IDS) {
        if (map.getLayer(layerId)) wantedStack.push(layerId)
      }
    } else {
      const layerId = idsForLayer(layer.id).layerId
      if (desiredRasterIds.has(layer.id) && map.getLayer(layerId)) wantedStack.push(layerId)
    }
  }
  if (currentAtlasStack(map).join('|') !== wantedStack.join('|')) {
    const beforeId = beforeLightingId(map)
    for (const layerId of wantedStack) map.moveLayer(layerId, beforeId)
  }
}

export function updatePlaceMarker(el, place, selected = false) {
  const type = getPlaceType(place?.type)
  el.style.setProperty('--pin-color', type?.color || '#d8d8d8')
  el.classList.toggle('is-selected', !!selected)
  el.dataset.placeId = place?.id || ''
  const label = el.querySelector('.atlas-pin-label')
  if (label) label.textContent = place?.name || 'Lugar'
  el.setAttribute('aria-label', `${place?.name || 'Lugar'}${type ? ` — ${type.label}` : ''}`)
  const dot = el.querySelector('.atlas-pin-dot')
  if (dot && dot.dataset.icon !== type?.icon) {
    dot.dataset.icon = type?.icon || 'MapPin'
    dot.innerHTML = placeIconSvg(type?.icon)
  }
}

export function createPlaceMarker(place, { selected = false, draggable = false, onClick, onDragEnd } = {}) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'atlas-pin'
  el.innerHTML = `
    <span class="atlas-pin-label"></span>
    <span class="atlas-pin-dot"></span>
    <span class="atlas-pin-tail" aria-hidden="true"></span>
  `
  updatePlaceMarker(el, place, selected)

  const marker = new Marker({
    element: el,
    anchor: 'bottom',
    opacityWhenCovered: 0,
    ...(draggable ? { draggable: true, clickTolerance: 4 } : {}),
  }).setLngLat([place.lon, place.lat])

  if (onClick) {
    el.addEventListener('click', (event) => {
      // Retornar `false` deixa o clique seguir para o mapa (usado no modo de
      // posicionamento do editor: clicar sobre um pino existente escolhe a
      // coordenada daquele ponto em vez de abrir o pino).
      if (onClick(place) === false) return
      event.stopPropagation()
    })
  }
  if (draggable && onDragEnd) {
    marker.on('dragend', () => {
      const { lat, lng } = marker.getLngLat()
      onDragEnd({ lat, lon: lng })
    })
  }

  return marker
}

// ─── Textos do mapa (labels) ───────────────────────────────────────────────
// Marcadores HTML com apenas o texto (sem pino). Na página pública são
// `pointer-events: none`; no editor são botões clicáveis para edição.

export function updateLabelMarker(el, label, selected = false) {
  const size = getLabelSize(label?.size) || getLabelSize('medium')
  const color = getLabelColor(label?.color) || getLabelColor('claro')
  const text = label?.text || 'Texto'
  el.dataset.labelId = label?.id || ''
  el.style.fontSize = `${size.px}px`
  el.style.setProperty('--label-color', color.value)
  el.classList.toggle('is-selected', !!selected)
  el.dataset.lodKey = `${text}|${size.id}`
  if (el.textContent !== text) el.textContent = text
  if (el.classList.contains('is-interactive')) {
    el.setAttribute('aria-label', `Texto do mapa: ${text}`)
  }
}

export function createLabelMarker(label, {
  selected = false, draggable = false, interactive = false, onClick, onDragEnd,
} = {}) {
  const el = document.createElement(interactive ? 'button' : 'span')
  if (interactive) el.type = 'button'
  else el.setAttribute('aria-hidden', 'true')
  el.className = interactive ? 'atlas-label is-interactive' : 'atlas-label'
  updateLabelMarker(el, label, selected)

  const marker = new Marker({
    element: el,
    anchor: 'center',
    opacityWhenCovered: 0,
    ...(draggable ? { draggable: true, clickTolerance: 4 } : {}),
  }).setLngLat([normalizeLon(label.lon), label.lat])

  if (onClick) {
    el.addEventListener('click', (event) => {
      // Retornar `false` deixa o clique seguir para o mapa (modo de
      // posicionamento do editor).
      if (onClick(label) === false) return
      event.stopPropagation()
    })
  }
  if (draggable && onDragEnd) {
    marker.on('dragend', () => {
      const { lat, lng } = marker.getLngLat()
      onDragEnd({ lat, lon: lng })
    })
  }

  return marker
}

// ─── Níveis de detalhe (LOD) em tempo real ─────────────────────────────────
// Aplica zoom mínimo + anti-colisão aos marcadores HTML. A matemática fica em
// shared/atlasLod.js; aqui só projetamos coordenadas e medimos os textos.

const PIN_BOX_WIDTH = 36
const PIN_BOX_HEIGHT = 42
const PIN_COLLISION_GAP = 4
const LABEL_COLLISION_GAP = 6

const labelBoxCache = new WeakMap()

function toIdSet(value) {
  if (!value) return new Set()
  if (value instanceof Set) return value
  return new Set(value)
}

function markerCovered(el) {
  return el.classList.contains('maplibregl-marker-covered')
}

// Mede o texto uma única vez por combinação texto+tamanho (fica em cache).
function measureLabel(el) {
  const key = el.dataset.lodKey || el.textContent || ''
  const cached = labelBoxCache.get(el)
  if (cached && cached.key === key && cached.width > 0 && cached.height > 0) return cached
  const box = { key, width: el.offsetWidth || 80, height: el.offsetHeight || 18 }
  labelBoxCache.set(el, box)
  return box
}

// `showAll: true` mostra tudo (editor sem a prévia pública). Caso contrário,
// aplica o zoom mínimo de cada item e a anti-colisão (pinos e textos são
// resolvidos separadamente: textos ficam atrás dos pinos). Itens atrás do
// globo não participam da colisão — o MapLibre já os deixa invisíveis.
export function applyAtlasLod({
  map, places = [], labels = [],
  placeMarkers = new Map(), labelMarkers = new Map(),
  forcedPlaceIds, forcedLabelIds, showAll = false,
} = {}) {
  if (!map) return

  if (showAll) {
    for (const marker of placeMarkers.values()) marker.getElement().classList.remove('is-lod-hidden')
    for (const marker of labelMarkers.values()) marker.getElement().classList.remove('is-lod-hidden')
    return
  }

  const zoom = map.getZoom()
  const forcedPlaces = toIdSet(forcedPlaceIds)
  const forcedLabels = toIdSet(forcedLabelIds)
  const pinCandidates = []
  const labelCandidates = []
  const pinState = new Map()
  const labelState = new Map()

  for (const place of places) {
    const marker = placeMarkers.get(place.id)
    if (!marker) continue
    const el = marker.getElement()
    const forced = forcedPlaces.has(place.id)
    const minZoom = resolvePinMinZoom(place)
    const eligible = forced || zoom >= minZoom
    let keep = false
    if (eligible) {
      if (markerCovered(el)) {
        keep = true
      } else {
        const pt = map.project([normalizeLon(place.lon), place.lat])
        pinCandidates.push({
          id: place.id,
          left: pt.x - PIN_BOX_WIDTH / 2,
          right: pt.x + PIN_BOX_WIDTH / 2,
          top: pt.y - PIN_BOX_HEIGHT,
          bottom: pt.y + 2,
          minZoom,
          priority: getPinPriority(place),
          name: place.name || '',
          forced,
        })
      }
    }
    pinState.set(place.id, { el, eligible, keep })
  }

  for (const label of labels) {
    const marker = labelMarkers.get(label.id)
    if (!marker) continue
    const el = marker.getElement()
    const forced = forcedLabels.has(label.id)
    const minZoom = resolveLabelMinZoom(label)
    const eligible = forced || zoom >= minZoom
    let keep = false
    if (eligible) {
      if (markerCovered(el)) {
        keep = true
      } else {
        const pt = map.project([normalizeLon(label.lon), label.lat])
        const box = measureLabel(el)
        labelCandidates.push({
          id: label.id,
          left: pt.x - box.width / 2,
          right: pt.x + box.width / 2,
          top: pt.y - box.height / 2,
          bottom: pt.y + box.height / 2,
          minZoom,
          priority: getLabelPriority(label),
          name: label.text || '',
          forced,
        })
      }
    }
    labelState.set(label.id, { el, eligible, keep })
  }

  const visiblePins = resolveCollisions(pinCandidates, { gap: PIN_COLLISION_GAP })
  const visibleLabels = resolveCollisions(labelCandidates, { gap: LABEL_COLLISION_GAP })

  for (const [id, state] of pinState) {
    const visible = state.eligible && (state.keep || visiblePins.has(id))
    state.el.classList.toggle('is-lod-hidden', !visible)
  }
  for (const [id, state] of labelState) {
    const visible = state.eligible && (state.keep || visibleLabels.has(id))
    state.el.classList.toggle('is-lod-hidden', !visible)
  }
}

// Agenda `callback` no máximo uma vez por frame enquanto o mapa se move ou
// muda de tamanho (usado para atualizar o LOD e o indicador de zoom).
export function onMapMove(map, callback) {
  let raf = 0
  const schedule = () => {
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      callback()
    })
  }
  map.on('move', schedule)
  map.on('resize', schedule)
  return () => {
    if (raf) cancelAnimationFrame(raf)
    map.off('move', schedule)
    map.off('resize', schedule)
  }
}

export function supportsWebGL() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}
