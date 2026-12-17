// ─── Níveis de detalhe do Atlas (módulo PURO) ───────────────────────────────
// O zoom é o eixo central do atlas: cada pino/texto tem um zoom mínimo para
// aparecer (automático pelo tipo/tamanho ou definido no editor) e uma
// prioridade para resolver colisões na tela. Sem React, MapLibre ou DOM —
// pode ser reaproveitado pelo site, pelas funções da Vercel e pelo app mobile.

import {
  ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM, ATLAS_INITIAL_ZOOM,
  getPlaceType, getLabelSize, normalizeMinZoom,
} from './geo.js'

// Zoom usado ao voar até um pino escolhido na lista/busca.
export const ATLAS_FOCUS_ZOOM = 3.2

// Faixas de zoom exibidas no indicador do mapa. Cada faixa começa onde um
// novo grupo de elementos passa a aparecer (ver padrões abaixo).
export const ZOOM_BANDS = [
  { id: 'world',     label: 'Mundo',      min: ATLAS_MIN_ZOOM },
  { id: 'continent', label: 'Continente', min: 1.6 },
  { id: 'region',    label: 'Região',     min: 2.8 },
  { id: 'local',     label: 'Local',      min: 3.8 },
]

export { ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM, ATLAS_INITIAL_ZOOM }

export function getZoomBand(zoom) {
  const z = Number(zoom)
  if (!Number.isFinite(z)) return ZOOM_BANDS[0]
  let band = ZOOM_BANDS[0]
  for (const candidate of ZOOM_BANDS) {
    if (z >= candidate.min) band = candidate
  }
  return band
}

// Formata o zoom com vírgula decimal (ex.: 2.8 → "2,8").
export function formatZoom(zoom, decimals = 1) {
  const n = Number(zoom)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(decimals).replace('.', ',')
}

// ─── Zoom mínimo e prioridade ───────────────────────────────────────────────

// Zoom mínimo manual do item (se válido) ou o padrão do tipo/tamanho.
export function resolvePinMinZoom(place) {
  const manual = normalizeMinZoom(place?.minZoom)
  if (manual !== null) return manual
  return getPlaceType(place?.type)?.minZoom ?? 3.8
}

export function resolveLabelMinZoom(label) {
  const manual = normalizeMinZoom(label?.minZoom)
  if (manual !== null) return manual
  return getLabelSize(label?.size)?.minZoom ?? 2.4
}

// Desempate de colisão entre itens com o mesmo zoom mínimo.
export function getPinPriority(place) {
  return getPlaceType(place?.type)?.rank ?? 0
}

export function getLabelPriority(label) {
  return getLabelSize(label?.size)?.px ?? 15
}

// ─── Anti-colisão na tela ───────────────────────────────────────────────────
// Cada item é uma caixa em pixels da tela:
//   { id, left, top, right, bottom, minZoom, priority, name, forced }
// Ordem: itens forçados (selecionado/rascunho) primeiro; depois menor zoom
// mínimo (apareceu antes); depois maior prioridade; depois nome (pt-BR).

export function compareLodItems(a, b) {
  if (!!a?.forced !== !!b?.forced) return a?.forced ? -1 : 1
  const za = Number(a?.minZoom) || 0
  const zb = Number(b?.minZoom) || 0
  if (za !== zb) return za - zb
  const pa = Number(a?.priority) || 0
  const pb = Number(b?.priority) || 0
  if (pa !== pb) return pb - pa
  return String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'pt-BR')
}

export function boxesCollide(a, b, gap = 0) {
  return (
    a.left < b.right + gap &&
    a.right > b.left - gap &&
    a.top < b.bottom + gap &&
    a.bottom > b.top - gap
  )
}

// Resolve colisões de forma gulosa: itens forçados sempre aparecem e ocupam
// espaço; os demais entram na ordem de prioridade e só ficam visíveis se não
// colidirem com um já aceito. Devolve o Set de ids visíveis.
export function resolveCollisions(items, { gap = 6 } = {}) {
  const sorted = [...(items || [])].sort(compareLodItems)
  const visible = new Set()
  const accepted = []
  for (const item of sorted) {
    if (item.forced) {
      visible.add(item.id)
      accepted.push(item)
      continue
    }
    if (accepted.some(other => boxesCollide(item, other, gap))) continue
    visible.add(item.id)
    accepted.push(item)
  }
  return visible
}
