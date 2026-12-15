// ─── Utilidades de artigos (módulo PURO) ─────────────────────────────────────
// Fonte única para o site (src/lib/articleUtils.js reexporta) e para o app
// mobile: relacionados, backlinks, links quebrados, páginas órfãs, relações e
// árvore genealógica. Sem React, sem Firebase, sem APIs de navegador.

import { buildArticleIndex, extractWikiLinks, resolveWikiTarget } from './wikilink.js'
import { isPublished } from './articles.js'

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>',
  '&quot;': '"', '&#39;': "'", '&apos;': "'", '&mdash;': '—',
  '&ndash;': '–', '&hellip;': '…',
}

// Texto puro de um HTML — usado para busca, diff e descrições.
export function stripHtml(html) {
  return String(html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|#39|apos|mdash|ndash|hellip);/g, m => ENTITIES[m] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function sortByTitle(a, b) {
  return String(a?.title || '').localeCompare(String(b?.title || ''), 'pt-BR')
}

// ─── Relacionados ────────────────────────────────────────────────────────────
// Pontuação: mesma categoria (+3), mesmo universo (+2), tags em comum (+2),
// menção mútua (+4). Só entra quem tem alguma afinidade.
export function getRelatedArticles(article, all = [], n = 6) {
  if (!article) return []
  const tags = new Set((article.tags || []).map(t => String(t).toLowerCase()))
  const content = String(article.content || '').toLowerCase()
  const selfCode = article.code ? `[[${article.code.toLowerCase()}]]` : null

  return all
    .filter(a => a.id !== article.id && isPublished(a))
    .map(a => {
      let score = 0
      if (a.category === article.category) score += 3
      if (a.universe && a.universe === article.universe) score += 2
      for (const t of a.tags || []) {
        if (tags.has(String(t).toLowerCase())) score += 2
      }
      if (selfCode && String(a.content || '').toLowerCase().includes(selfCode)) score += 4
      if (a.code && content.includes(`[[${a.code.toLowerCase()}]]`)) score += 4
      return { a, score }
    })
    .filter(x => x.score > 0)
    .sort((x, y) => y.score - x.score || sortByTitle(x.a, y.a))
    .slice(0, n)
    .map(x => x.a)
}

// ─── Backlinks ───────────────────────────────────────────────────────────────
// Mapa: id do artigo alvo → Map(id da origem → artigo de origem).
export function computeBacklinksMap(articles = []) {
  const index = buildArticleIndex(articles)
  const map = new Map()

  for (const src of articles) {
    const seen = new Set()
    for (const { target } of extractWikiLinks(src.content)) {
      const { article } = resolveWikiTarget(target, index)
      if (!article || article.id === src.id || seen.has(article.id)) continue
      seen.add(article.id)
      if (!map.has(article.id)) map.set(article.id, new Map())
      map.get(article.id).set(src.id, src)
    }
  }
  return map
}

export function getBacklinks(article, articles = []) {
  if (!article) return []
  const map = computeBacklinksMap(articles)
  return [...(map.get(article.id)?.values() || [])]
    .filter(isPublished)
    .sort(sortByTitle)
}

// ─── Links quebrados ─────────────────────────────────────────────────────────
// Agrupa menções que não resolvem para nenhum artigo (inclui ambíguas).
export function computeBrokenLinks(articles = []) {
  const index = buildArticleIndex(articles)
  const groups = new Map()

  for (const src of articles) {
    for (const { target, custom } of extractWikiLinks(src.content)) {
      const { article, ambiguous } = resolveWikiTarget(target, index)
      if (article) continue
      const key = target.toLowerCase()
      if (!groups.has(key)) {
        groups.set(key, {
          target,
          label: custom || target,
          ambiguous: false,
          sources: new Map(),
        })
      }
      const group = groups.get(key)
      if (ambiguous) group.ambiguous = true
      group.sources.set(src.id, src)
    }
  }

  return [...groups.values()]
    .map(g => ({ ...g, sources: [...g.sources.values()].sort(sortByTitle) }))
    .sort((a, b) => a.target.localeCompare(b.target, 'pt-BR'))
}

// ─── Páginas órfãs ───────────────────────────────────────────────────────────
export function computeOrphans(articles = []) {
  const map = computeBacklinksMap(articles)
  return articles
    .filter(a => isPublished(a) && !(map.get(a.id)?.size))
    .sort(sortByTitle)
}

// ─── Relações e família ──────────────────────────────────────────────────────
export function resolveCodes(codes, index) {
  return (codes || [])
    .filter(Boolean)
    .map(code => ({ code, article: resolveWikiTarget(code, index).article }))
}

export function resolveFamily(family, index) {
  return {
    parents: resolveCodes(family?.parents, index),
    spouses: resolveCodes(family?.spouses, index),
    children: resolveCodes(family?.children, index),
  }
}

export function resolveRelations(relations, index) {
  return (relations || [])
    .filter(r => r && r.code)
    .map(r => ({ ...r, article: resolveWikiTarget(r.code, index).article }))
}

export const RELATION_TYPES = [
  { id: 'ally', label: 'Aliado', color: 'teal' },
  { id: 'enemy', label: 'Inimigo', color: 'red' },
  { id: 'affiliation', label: 'Afiliação', color: 'navy' },
  { id: 'family', label: 'Família', color: 'gold' },
]
