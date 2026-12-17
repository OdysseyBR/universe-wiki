// ─── Geografia do Atlas (módulo PURO) ───────────────────────────────────────
// Fonte única para o site, as funções do Vercel e o futuro app mobile.
// Sem React, Firebase ou APIs do Node.
//
// O planeta Valenmor usa uma textura equiretangular 2:1. Os pinos guardam
// latitude/longitude geográficas; a textura web é pré-distorcida para Mercator
// (scripts/prepare-atlas-texture.mjs) para casar com a projeção do MapLibre.

import { normalizeText } from './search.js'

export const ATLAS_ID = 'valenmor'
export const ATLAS_NAME = 'Valenmor'
export const ATLAS_WIDTH = 8192
export const ATLAS_HEIGHT = 4096
export const ATLAS_WEB_WIDTH = 4096
export const ATLAS_WEB_HEIGHT = 2048

// Limite da projeção Web Mercator usada pelo MapLibre/globo.
export const MERCATOR_MAX_LAT = 85.0511287798

// ─── Zoom do Atlas ──────────────────────────────────────────────────────────
// O zoom é o eixo central do atlas (ver shared/atlasLod.js): cada pino/texto
// tem um zoom mínimo para aparecer. `minZoom` é opcional e, quando ausente,
// usa o padrão do tipo/tamanho do item.
export const ATLAS_MIN_ZOOM = 0.65
export const ATLAS_INITIAL_ZOOM = 1.45
export const ATLAS_MAX_ZOOM = 7

// Devolve o zoom manual (arredondado em décimos) ou null para "automático".
export function normalizeMinZoom(value) {
  if (value === '' || value === null || value === undefined) return null
  const n = toFiniteNumber(value)
  if (!Number.isFinite(n)) return null
  const clamped = Math.max(ATLAS_MIN_ZOOM, Math.min(ATLAS_MAX_ZOOM, n))
  return Math.round(clamped * 10) / 10
}

export function isValidAtlasMinZoom(value) {
  const n = toFiniteNumber(value)
  return Number.isFinite(n) && n >= ATLAS_MIN_ZOOM && n <= ATLAS_MAX_ZOOM
}

// ─── Tipos de pino ──────────────────────────────────────────────────────────
// `icon` é a CHAVE do ícone lucide (o módulo continua puro, sem JSX).
// A ordem aqui é a ordem dos filtros e da legenda no site.
// `minZoom` é o zoom padrão para o pino aparecer; `rank` desempata colisões
// entre pinos com o mesmo zoom mínimo (maior aparece primeiro).

export const PLACE_TYPES = [
  { id: 'continente', label: 'Continente/Região', short: 'Continente', icon: 'Globe2',   color: '#c9a15c', minZoom: 1.8, rank: 100 },
  { id: 'reino',      label: 'Reino/Nação',       short: 'Reino',      icon: 'Crown',    color: '#e0b52c', minZoom: 1.8, rank: 90 },
  { id: 'cidade',     label: 'Cidade',            short: 'Cidade',     icon: 'Building2',color: '#e86a4a', minZoom: 2.8, rank: 70 },
  { id: 'vila',       label: 'Vila/Assentamento', short: 'Vila',       icon: 'Home',     color: '#f2a65a', minZoom: 3.8, rank: 40 },
  { id: 'fortaleza',  label: 'Fortaleza/Castelo', short: 'Fortaleza',  icon: 'Castle',   color: '#aab6c4', minZoom: 2.8, rank: 65 },
  { id: 'floresta',   label: 'Floresta',          short: 'Floresta',   icon: 'Trees',    color: '#4fae6a', minZoom: 2.8, rank: 55 },
  { id: 'montanha',   label: 'Montanha/Serra',    short: 'Montanha',   icon: 'Mountain', color: '#b7c4cf', minZoom: 2.8, rank: 55 },
  { id: 'rio',        label: 'Rio/Lago/Mar',      short: 'Água',       icon: 'Waves',    color: '#4fb3d9', minZoom: 2.8, rank: 50 },
  { id: 'ilha',       label: 'Ilha',              short: 'Ilha',       icon: 'Palmtree', color: '#37c2a5', minZoom: 2.8, rank: 50 },
  { id: 'ruina',      label: 'Ruína/Templo',      short: 'Ruína',      icon: 'Landmark', color: '#b07cc6', minZoom: 3.8, rank: 35 },
  { id: 'outro',      label: 'Outro',             short: 'Outro',      icon: 'MapPin',   color: '#d8d8d8', minZoom: 3.8, rank: 10 },
]

export const PLACE_TYPE_IDS = PLACE_TYPES.map(t => t.id)

export function getPlaceType(id) {
  return PLACE_TYPES.find(t => t.id === id) || null
}

export function normalizePlaceType(id) {
  return getPlaceType(id) ? id : 'outro'
}

export function placeTypeLabel(id) {
  return getPlaceType(id)?.label || 'Outro'
}

// ─── Coordenadas ────────────────────────────────────────────────────────────

export function isValidLatitude(lat) {
  return Number.isFinite(lat) && lat >= -90 && lat <= 90
}

export function isValidLongitude(lon) {
  return Number.isFinite(lon) && lon >= -180 && lon <= 180
}

// Latitude visível no globo (além de ±85,05° a textura Mercator não existe).
export function isAtlasLatitude(lat) {
  return Number.isFinite(lat) && lat >= -MERCATOR_MAX_LAT && lat <= MERCATOR_MAX_LAT
}

export function clampLat(lat) {
  const n = Number(lat)
  if (!Number.isFinite(n)) return 0
  return Math.max(-90, Math.min(90, n))
}

// Normaliza para o intervalo [-180, 180). Entrada não numérica vira NaN.
export function normalizeLon(lon) {
  let n = toFiniteNumber(lon)
  if (!Number.isFinite(n)) return NaN
  n = ((n + 180) % 360 + 360) % 360 - 180
  return n
}

function toFiniteNumber(value) {
  if (value === '' || value === null || value === undefined) return NaN
  const n = Number(value)
  return Number.isFinite(n) ? n : NaN
}

// Equiretangular: (0,0) no canto superior esquerdo da textura master.
export function latLonToPixel(lat, lon, width = ATLAS_WIDTH, height = ATLAS_HEIGHT) {
  return {
    x: ((normalizeLon(lon) + 180) / 360) * width,
    y: ((90 - clampLat(lat)) / 180) * height,
  }
}

export function pixelToLatLon(x, y, width = ATLAS_WIDTH, height = ATLAS_HEIGHT) {
  return {
    lat: 90 - (Number(y) / height) * 180,
    lon: (Number(x) / width) * 360 - 180,
  }
}

// Web Mercator normalizado (0..1), útil para testes e para a API.
export function latLonToMercator(lat, lon) {
  const clamped = Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, Number(lat) || 0))
  const rad = (clamped * Math.PI) / 180
  return {
    x: (normalizeLon(lon) + 180) / 360,
    y: 0.5 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / (2 * Math.PI),
  }
}

export function mercatorToLatLon(x, y) {
  const lon = Number(x) * 360 - 180
  const lat = (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * Number(y)))) - Math.PI / 2) * 180 / Math.PI
  return { lat, lon }
}

export function formatLat(lat, decimals = 2) {
  const n = Math.abs(Number(lat) || 0).toFixed(decimals).replace('.', ',')
  return `${n}° ${lat >= 0 ? 'N' : 'S'}`
}

export function formatLon(lon, decimals = 2) {
  const n = Math.abs(Number(lon) || 0).toFixed(decimals).replace('.', ',')
  return `${n}° ${lon >= 0 ? 'L' : 'O'}`
}

export function formatCoordinates(lat, lon, decimals = 2) {
  return `${formatLat(lat, decimals)} · ${formatLon(lon, decimals)}`
}

// ─── Normalização e validação de pinos ──────────────────────────────────────

const NAME_MAX = 120
const DESCRIPTION_MAX = 2000
const IMAGE_MAX = 500
const ARTICLE_CODE_MAX = 120
const ARTICLE_ID_MAX = 128
const ARTICLE_TITLE_MAX = 300
const TAGS_MAX = 8
const TAG_MAX = 30

export function normalizeTags(tags) {
  const list = Array.isArray(tags)
    ? tags
    : String(tags ?? '').split(',')
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const tag = String(raw ?? '').trim()
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(tag)
  }
  return out
}

export function normalizePlace(data = {}) {
  return {
    name: String(data.name ?? '').trim(),
    type: normalizePlaceType(data.type),
    lat: toFiniteNumber(data.lat),
    lon: normalizeLon(data.lon),
    description: String(data.description ?? '').trim(),
    image: String(data.image ?? '').trim(),
    articleCode: String(data.articleCode ?? '').trim(),
    articleId: String(data.articleId ?? '').trim(),
    articleTitle: String(data.articleTitle ?? '').trim(),
    tags: normalizeTags(data.tags),
    minZoom: normalizeMinZoom(data.minZoom),
  }
}

const HTTP_URL = /^https?:\/\/\S+$/i

// Valida e devolve o pino já normalizado. `errors` é indexado por campo.
export function validatePlace(data = {}) {
  const value = normalizePlace(data)
  const rawLon = toFiniteNumber(data.lon)
  const errors = {}

  if (!value.name) errors.name = 'Informe o nome do lugar.'
  else if (value.name.length > NAME_MAX) errors.name = `O nome deve ter no máximo ${NAME_MAX} caracteres.`

  if (!getPlaceType(value.type)) errors.type = 'Tipo de pino inválido.'

  if (!isAtlasLatitude(value.lat)) errors.lat = 'A latitude deve ficar entre -85,05 e 85,05 (limite do globo).'
  if (!isValidLongitude(rawLon)) errors.lon = 'A longitude deve ficar entre -180 e 180.'

  if (value.description.length > DESCRIPTION_MAX) errors.description = `A descrição deve ter no máximo ${DESCRIPTION_MAX} caracteres.`
  if (value.image.length > IMAGE_MAX) errors.image = 'A URL da imagem é muito longa.'
  else if (value.image && !HTTP_URL.test(value.image)) errors.image = 'Informe uma URL de imagem válida (http/https).'

  if (value.articleCode.length > ARTICLE_CODE_MAX) errors.articleCode = 'O código do artigo é muito longo.'
  if (value.articleId.length > ARTICLE_ID_MAX) errors.articleId = 'O identificador do artigo é muito longo.'
  if (value.articleTitle.length > ARTICLE_TITLE_MAX) errors.articleTitle = 'O título do artigo é muito longo.'

  if (value.tags.length > TAGS_MAX) errors.tags = `Use no máximo ${TAGS_MAX} tags.`
  else if (value.tags.some(t => t.length > TAG_MAX)) errors.tags = `Cada tag deve ter no máximo ${TAG_MAX} caracteres.`

  if (hasMinZoom(data.minZoom) && !isValidAtlasMinZoom(data.minZoom)) {
    errors.minZoom = `O zoom mínimo deve ficar entre ${formatZoomLimit(ATLAS_MIN_ZOOM)} e ${ATLAS_MAX_ZOOM}.`
  }

  return { ok: Object.keys(errors).length === 0, errors, value }
}

function hasMinZoom(value) {
  return value !== '' && value !== null && value !== undefined
}

function formatZoomLimit(value) {
  return String(value).replace('.', ',')
}

// ─── Textos do mapa (labels) ────────────────────────────────────────────────
// Textos livres posicionados no globo (nomes de regiões, mares, desertos...).
// Diferente dos pinos, não têm card, artigo vinculado nem entram na lista
// pública: são tipografia do mapa.

export const LABEL_SIZES = [
  { id: 'small',  label: 'Pequeno', px: 11, minZoom: 3.2 },
  { id: 'medium', label: 'Médio',   px: 15, minZoom: 2.4 },
  { id: 'large',  label: 'Grande',  px: 21, minZoom: 1.6 },
]

export const LABEL_SIZE_IDS = LABEL_SIZES.map(s => s.id)

export function getLabelSize(id) {
  return LABEL_SIZES.find(s => s.id === id) || null
}

export function normalizeLabelSize(id) {
  return getLabelSize(id) ? id : 'medium'
}

export const LABEL_COLORS = [
  { id: 'claro',   label: 'Claro',   value: '#f4ecd8' },
  { id: 'dourado', label: 'Dourado', value: '#e8c45c' },
  { id: 'azul',    label: 'Azul',    value: '#a6d8f0' },
]

export const LABEL_COLOR_IDS = LABEL_COLORS.map(c => c.id)

export function getLabelColor(id) {
  return LABEL_COLORS.find(c => c.id === id) || null
}

export function normalizeLabelColor(id) {
  return getLabelColor(id) ? id : 'claro'
}

const LABEL_TEXT_MAX = 120

export function normalizeLabel(data = {}) {
  return {
    text: String(data.text ?? '').trim(),
    size: normalizeLabelSize(data.size),
    color: normalizeLabelColor(data.color),
    lat: toFiniteNumber(data.lat),
    lon: normalizeLon(data.lon),
    minZoom: normalizeMinZoom(data.minZoom),
  }
}

// Valida e devolve o texto já normalizado. `errors` é indexado por campo.
export function validateLabel(data = {}) {
  const value = normalizeLabel(data)
  const rawLon = toFiniteNumber(data.lon)
  const errors = {}

  if (!value.text) errors.text = 'Informe o texto.'
  else if (value.text.length > LABEL_TEXT_MAX) errors.text = `O texto deve ter no máximo ${LABEL_TEXT_MAX} caracteres.`

  if (!isAtlasLatitude(value.lat)) errors.lat = 'A latitude deve ficar entre -85,05 e 85,05 (limite do globo).'
  if (!isValidLongitude(rawLon)) errors.lon = 'A longitude deve ficar entre -180 e 180.'

  if (hasMinZoom(data.minZoom) && !isValidAtlasMinZoom(data.minZoom)) {
    errors.minZoom = `O zoom mínimo deve ficar entre ${formatZoomLimit(ATLAS_MIN_ZOOM)} e ${ATLAS_MAX_ZOOM}.`
  }

  return { ok: Object.keys(errors).length === 0, errors, value }
}

// ─── Busca e filtros ────────────────────────────────────────────────────────

// Devolve a pontuação (maior = mais relevante) ou null quando não casa.
export function placeMatchesQuery(place, query) {
  const terms = normalizeText(query).split(' ').filter(Boolean)
  if (!terms.length) return 0

  const name = normalizeText(place?.name)
  const description = normalizeText(place?.description)
  const tags = normalizeText((place?.tags || []).join(' '))
  const type = normalizeText(placeTypeLabel(place?.type))
  const article = normalizeText(place?.articleTitle)

  let score = 0
  for (const term of terms) {
    if (name.startsWith(term)) score += 8
    else if (name.includes(term)) score += 6
    else if (tags.includes(term)) score += 4
    else if (type.includes(term)) score += 3
    else if (article.includes(term)) score += 2
    else if (description.includes(term)) score += 1
    else return null
  }
  return score
}

// `types` ausente/null = todos os tipos; lista vazia = nenhum tipo.
// `query` vazio = ordem alfabética.
export function filterPlaces(places, { query = '', types = null } = {}) {
  const typeSet = types == null ? null : (types instanceof Set ? types : new Set(types))
  const ranked = []

  for (const place of places || []) {
    if (typeSet && !typeSet.has(normalizePlaceType(place?.type))) continue
    const score = placeMatchesQuery(place, query)
    if (score === null) continue
    ranked.push({ place, score })
  }

  ranked.sort((a, b) =>
    b.score - a.score ||
    String(a.place?.name || '').localeCompare(String(b.place?.name || ''), 'pt-BR')
  )
  return ranked.map(r => r.place)
}

export function countPlacesByType(places) {
  const counts = Object.fromEntries(PLACE_TYPE_IDS.map(id => [id, 0]))
  for (const place of places || []) {
    const id = normalizePlaceType(place?.type)
    counts[id] += 1
  }
  return counts
}

// ─── Busca de textos do mapa (editor) ───────────────────────────────────────

// Busca por texto sem diferenciar acentos/caixa; todos os termos precisam
// casar. Sem consulta, devolve em ordem alfabética (pt-BR).
export function filterLabels(labels, query = '') {
  const terms = normalizeText(query).split(' ').filter(Boolean)
  const list = []
  for (const label of labels || []) {
    const text = normalizeText(label?.text)
    if (terms.every(term => text.includes(term))) list.push(label)
  }
  return list.sort((a, b) =>
    String(a?.text || '').localeCompare(String(b?.text || ''), 'pt-BR')
  )
}
