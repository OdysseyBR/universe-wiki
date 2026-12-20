// ─── Camadas do Atlas (módulo PURO) ─────────────────────────────────────────
// Cada camada é uma imagem equiretangular 2:1 com transparência (ex.: relevo,
// fronteiras, rotas marítimas), pré-distorcida para Mercator por
// scripts/prepare-atlas-layer.mjs e exibida por cima do globo, ou — no modo
// `relief3d` — o relevo no terreno nativo do MapLibre (DEM de
// scripts/prepare-atlas-relief.mjs). Fonte única para o site, as funções do
// Vercel e o futuro app mobile. Sem React/Firebase/DOM.

import { normalizeText } from './search.js'

// Pasta pública onde o script grava as versões Mercator das camadas.
export const LAYER_IMAGE_PREFIX = '/atlas/layers/'

export const LAYER_DEFAULT_OPACITY = 0.7
export const LAYER_OPACITY_MIN = 0.05
export const LAYER_OPACITY_MAX = 1

export const LAYER_NAME_MAX = 120
export const LAYER_DESCRIPTION_MAX = 300
export const LAYER_ORDER_MAX = 9999

// Modo de renderização da camada: imagem Mercator sobreposta (padrão) ou
// relevo 3D no terreno nativo do MapLibre. Documentos antigos não têm o campo
// e continuam sendo tratados como imagem.
export const LAYER_RENDER_MODE_IMAGE = 'image'
export const LAYER_RENDER_MODE_RELIEF3D = 'relief3d'
export const LAYER_RENDER_MODES = Object.freeze([LAYER_RENDER_MODE_IMAGE, LAYER_RENDER_MODE_RELIEF3D])

const HTTP_URL = /^https?:\/\/\S+$/i
const LOCAL_LAYER_IMAGE = /^\/atlas\/layers\/[a-z0-9][a-z0-9._-]*\.(webp|png)$/i

// "Rotas Marítimas" → "rotas-maritimas"; usado pelo script e pelo editor.
export function normalizeLayerSlug(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

function toFiniteNumber(value) {
  if (value === '' || value === null || value === undefined) return NaN
  const n = Number(value)
  return Number.isFinite(n) ? n : NaN
}

function normalizeBoolean(value) {
  if (typeof value === 'string') return value === 'true' || value === '1'
  return Boolean(value)
}

// Opacidade em decimal (0,05 a 1), arredondada em centésimos. Vazio/inválido
// usa o padrão de 70%.
export function normalizeLayerOpacity(value) {
  if (value === '' || value === null || value === undefined) return LAYER_DEFAULT_OPACITY
  const n = toFiniteNumber(value)
  if (!Number.isFinite(n)) return LAYER_DEFAULT_OPACITY
  const clamped = Math.max(LAYER_OPACITY_MIN, Math.min(LAYER_OPACITY_MAX, n))
  return Math.round(clamped * 100) / 100
}

export function isValidLayerOpacity(value) {
  const n = toFiniteNumber(value)
  return Number.isFinite(n) && n >= LAYER_OPACITY_MIN && n <= LAYER_OPACITY_MAX
}

// Ordem de empilhamento: inteiro de 0 a 9999 (menor fica embaixo no globo).
export function normalizeLayerOrder(value) {
  const n = toFiniteNumber(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(LAYER_ORDER_MAX, Math.round(n)))
}

export function isValidLayerOrder(value) {
  const n = toFiniteNumber(value)
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n <= LAYER_ORDER_MAX
}

// Caminho gerado pelo script (`/atlas/layers/...webp`) ou URL http(s).
export function isLayerImagePath(value) {
  const text = String(value ?? '').trim()
  return LOCAL_LAYER_IMAGE.test(text) || HTTP_URL.test(text)
}

export function normalizeLayerRenderMode(value) {
  return String(value ?? '').trim().toLowerCase() === LAYER_RENDER_MODE_RELIEF3D
    ? LAYER_RENDER_MODE_RELIEF3D
    : LAYER_RENDER_MODE_IMAGE
}

export function isValidLayerRenderMode(value) {
  return LAYER_RENDER_MODES.includes(value)
}

export function isRelief3DLayer(layer) {
  return normalizeLayerRenderMode(layer?.renderMode) === LAYER_RENDER_MODE_RELIEF3D
}

export function normalizeLayer(data = {}) {
  return {
    name: String(data.name ?? '').trim(),
    description: String(data.description ?? '').trim(),
    image: String(data.image ?? '').trim(),
    opacity: normalizeLayerOpacity(data.opacity),
    defaultVisible: normalizeBoolean(data.defaultVisible),
    order: normalizeLayerOrder(data.order),
    renderMode: normalizeLayerRenderMode(data.renderMode),
  }
}

// Valida e devolve a camada já normalizada. `errors` é indexado por campo.
export function validateLayer(data = {}) {
  const value = normalizeLayer(data)
  const errors = {}

  if (!value.name) errors.name = 'Informe o nome da camada.'
  else if (value.name.length > LAYER_NAME_MAX) errors.name = `O nome deve ter no máximo ${LAYER_NAME_MAX} caracteres.`

  if (value.description.length > LAYER_DESCRIPTION_MAX) {
    errors.description = `A descrição deve ter no máximo ${LAYER_DESCRIPTION_MAX} caracteres.`
  }

  if (!value.image) errors.image = 'Informe a imagem da camada.'
  else if (!isLayerImagePath(value.image)) {
    errors.image = 'Use um arquivo de /atlas/layers (.webp/.png) ou uma URL http(s).'
  }

  if (hasValue(data.opacity) && !isValidLayerOpacity(data.opacity)) {
    errors.opacity = `A opacidade deve ficar entre ${LAYER_OPACITY_MIN * 100}% e ${LAYER_OPACITY_MAX * 100}%.`
  }

  if (hasValue(data.order) && !isValidLayerOrder(data.order)) {
    errors.order = `A ordem deve ser um número inteiro entre 0 e ${LAYER_ORDER_MAX}.`
  }

  if (hasValue(data.renderMode) && !isValidLayerRenderMode(data.renderMode)) {
    errors.renderMode = 'Modo de renderização inválido.'
  }

  return { ok: Object.keys(errors).length === 0, errors, value }
}

function hasValue(value) {
  return value !== '' && value !== null && value !== undefined
}

// Ordem de empilhamento (crescente) e, no empate, nome em pt-BR.
export function sortLayers(layers) {
  return [...(layers || [])].sort((a, b) =>
    normalizeLayerOrder(a?.order) - normalizeLayerOrder(b?.order) ||
    String(a?.name || '').localeCompare(String(b?.name || ''), 'pt-BR')
  )
}

function normalizedLayerImage(layer) {
  return String(layer?.image ?? '').trim()
}

function sharesFallbackImage(a, b) {
  const image = normalizedLayerImage(a)
  return !!image && image === normalizedLayerImage(b)
}

// Liga uma camada respeitando a exclusão mútua: uma camada 3D desliga as
// outras 3D e as planas que usam a mesma imagem de reserva; ligar uma plana
// desliga a 3D correspondente. Puro: devolve um novo Set.
export function activateLayer(layers, activeIds, id) {
  const list = Array.isArray(layers) ? layers : []
  const next = new Set(activeIds instanceof Set ? activeIds : activeIds || [])
  const layer = list.find(item => item?.id === id)
  next.add(id)
  if (!layer) return next
  if (isRelief3DLayer(layer)) {
    for (const other of list) {
      if (!other || other.id === id) continue
      if (isRelief3DLayer(other) || sharesFallbackImage(other, layer)) next.delete(other.id)
    }
  } else {
    for (const other of list) {
      if (other && other.id !== id && isRelief3DLayer(other) && sharesFallbackImage(other, layer)) {
        next.delete(other.id)
      }
    }
  }
  return next
}

export function resolveLayerToggle(layers, activeIds, id) {
  const next = new Set(activeIds instanceof Set ? activeIds : activeIds || [])
  if (next.has(id)) {
    next.delete(id)
    return next
  }
  return activateLayer(layers, next, id)
}

// Remove ids inexistentes e conflitos que possam ter chegado do Firestore (ex.:
// duas camadas marcadas como padrão). Entre 3D conflitantes, vale a de maior
// ordem; a 3D sempre prevalece sobre a plana de mesma imagem.
export function normalizeActiveLayerIds(layers, activeIds) {
  const list = Array.isArray(layers) ? layers : []
  const known = new Set(list.map(layer => layer?.id).filter(Boolean))
  const next = new Set([...(activeIds instanceof Set ? activeIds : activeIds || [])].filter(id => known.has(id)))
  const activeRelief3D = sortLayers(list.filter(layer => isRelief3DLayer(layer) && next.has(layer.id)))
  if (activeRelief3D.length) {
    const winner = activeRelief3D[activeRelief3D.length - 1]
    for (const layer of list) {
      if (!layer || layer.id === winner.id) continue
      if ((isRelief3DLayer(layer) && next.has(layer.id)) || sharesFallbackImage(layer, winner)) {
        next.delete(layer.id)
      }
    }
  }
  return next
}

// Ids das camadas marcadas como "ativar por padrão" na página pública, já sem
// conflitos entre relevo plano e 3D.
export function getDefaultActiveLayerIds(layers) {
  const ids = sortLayers(layers)
    .filter(layer => layer?.defaultVisible && layer?.id)
    .map(layer => layer.id)
  return [...normalizeActiveLayerIds(layers, ids)]
}

// Próxima ordem sugerida ao criar uma camada (maior ordem + 1).
export function getNextLayerOrder(layers) {
  let max = 0
  for (const layer of layers || []) {
    const n = Number(layer?.order)
    if (Number.isFinite(n) && n > max) max = n
  }
  return Math.max(0, Math.round(max)) + 1
}

// Opacidade efetiva: ajuste da sessão (0–1) ou a padrão salva na camada.
export function resolveLayerOpacity(layer, override) {
  return normalizeLayerOpacity(override === undefined || override === null ? layer?.opacity : override)
}

export function formatLayerOpacity(value) {
  return `${Math.round(normalizeLayerOpacity(value) * 100)}%`
}

// Busca do editor: nome, descrição e arquivo; todos os termos precisam casar.
export function filterLayers(layers, query = '') {
  const terms = normalizeText(query).split(' ').filter(Boolean)
  const list = []
  for (const layer of layers || []) {
    const text = normalizeText(`${layer?.name || ''} ${layer?.description || ''} ${layer?.image || ''}`)
    if (terms.every(term => text.includes(term))) list.push(layer)
  }
  return sortLayers(list)
}
