// ─── Globo do Atlas (MapLibre) ──────────────────────────────────────────────
// Cria o mapa com a textura Mercator de Valenmor, os pinos e os textos do
// mapa (labels) em HTML. Usado pela página pública /atlas e pelo editor
// /manage-atlas.

import { Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  MERCATOR_MAX_LAT, getPlaceType, getLabelSize, getLabelColor, normalizeLon,
} from '../../shared/geo'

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
    sky: {
      'sky-color': '#04070d',
      'horizon-color': '#0b1d2a',
      'fog-color': '#0b1d2a',
      'fog-ground-blend': 0.55,
      'horizon-fog-blend': 0.55,
      'sky-horizon-blend': 0.55,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.9, 7, 0],
    },
    projection: { type: 'globe' },
  }
}

export function createAtlasMap(container, options = {}) {
  return new MapLibreMap({
    container,
    style: atlasStyle(),
    center: [0, 18],
    zoom: 1.45,
    minZoom: 0.65,
    maxZoom: 7,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    ...options,
  })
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

export function supportsWebGL() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}
