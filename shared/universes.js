// ─── Universos (fonte única de verdade) ──────────────────────────────────────
// Módulo PURO: importado pelo cliente (Vite) e pelas funções do Vercel em /api
// (que precisam do rótulo do universo ao pré-renderizar um artigo).

export const DEFAULT_UNIVERSES = [
  { id: 'geral',     label: 'Universo Geral' },
  { id: 'vaha',      label: 'Universo Vaha' },
  { id: 'vasoria',   label: 'Universo de Vasória' },
  { id: 'blackwood', label: 'Universos de Blackwood' },
  { id: 'arka',      label: 'Universo de Arka' },
]

export function slugifyUniverse(label) {
  return label
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

// Aceita tanto Timestamp do Firestore (toMillis) quanto Date do REST.
function toMillis(v) {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v.toMillis === 'function') return v.toMillis()
  return 0
}

// Mesmo padrão de subscribeToCategorias: universos padrão vêm do código e
// qualquer documento salvo no Firestore sobrescreve (ou cria um novo custom).
// `saved` são os documentos da coleção `universes` já decodificados.
export function mergeUniverses(saved = []) {
  const defaults = DEFAULT_UNIVERSES.map(d => {
    const override = saved.find(s => s.id === d.id)
    return { ...d, ...(override || {}), id: d.id, custom: false }
  })

  const custom = saved
    .filter(s => !DEFAULT_UNIVERSES.some(d => d.id === s.id))
    .map(s => ({ ...s, custom: true }))
    .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt))

  return [...defaults, ...custom]
}

// `universes` é a lista vinda do hook/merge; sem ela, cai nos padrões do código.
export function getUniverseLabel(id, universes = DEFAULT_UNIVERSES) {
  const u = universes.find(x => x.id === id)
  return u ? u.label : null
}
