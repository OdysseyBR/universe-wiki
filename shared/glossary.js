// ─── Glossário (módulo PURO) ─────────────────────────────────────────────────
// Termos da wiki e agrupamento alfabético compartilhados entre o site
// (src/pages/Glossary.jsx) e o app mobile.

export const WIKI_TERMS = [
  { term: 'Artigo', def: 'Página da wiki sobre um personagem, lugar, evento, conceito etc.' },
  { term: 'Backlink (Mencionado em)', def: 'Lista de outros artigos que citam este artigo com uma menção [[código]].' },
  { term: 'Código de menção', def: 'Identificador curto e único de um artigo, usado dentro de [[código]] para criar links entre páginas.' },
  { term: 'Infobox', def: 'Tabela lateral com os dados resumidos do artigo (ex.: nascimento, capital, governo).' },
  { term: 'Linha do tempo', def: 'Sequência cronológica de eventos; pode existir dentro de cada artigo e reunida na página Linha do tempo.' },
  { term: 'Mapa', def: 'Imagem de um território com marcadores clicáveis que apontam para artigos.' },
  { term: 'Rascunho', def: 'Artigo ainda não publicado, visível apenas para administradores.' },
  { term: 'Relação', def: 'Vínculo declarado entre dois artigos: aliado, inimigo, afiliação ou família.' },
  { term: 'Universo', def: 'Agrupamento temático ao qual um artigo pertence.' },
]

// Letra inicial (A–Z, sem acento) ou '#' para títulos que não começam com letra.
export function glossaryLetter(title) {
  const s = String(title || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const c = s[0]
  return c >= 'A' && c <= 'Z' ? c : '#'
}

// Agrupa entradas por letra inicial → [[letra, itens], ...] ordenado (A–Z, '#' no fim).
export function groupGlossaryEntries(entries = []) {
  const map = new Map()
  for (const item of entries) {
    const letter = glossaryLetter(item?.title)
    if (!map.has(letter)) map.set(letter, [])
    map.get(letter).push(item)
  }
  return [...map.entries()].sort((a, b) => {
    if (a[0] === '#') return 1
    if (b[0] === '#') return -1
    return a[0].localeCompare(b[0])
  })
}

// Filtra os termos da wiki pelo texto digitado (nome ou definição).
export function filterWikiTerms(query, terms = WIKI_TERMS) {
  const term = String(query ?? '').trim().toLowerCase()
  if (!term) return terms
  return terms.filter(t => t.term.toLowerCase().includes(term) || t.def.toLowerCase().includes(term))
}
