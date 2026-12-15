// ─── Menções entre artigos por CÓDIGO ÚNICO ──────────────────────────────────
// Cada artigo tem um código único (slug) e é mencionado por ele:
//
//   [[codigo-do-artigo]]          → link com o título atual do artigo
//   [[codigo-do-artigo|texto]]    → link com texto customizado
//
// Por que código e não título: dois artigos podem se chamar igual (ex.:
// "Thar" em Locais e "Thar" em Criaturas) e ainda assim ser mencionados sem
// conflito — cada um tem seu código.
//
// Compatibilidade com o sistema antigo [[Título]]: se o texto não casar com
// nenhum código, ele tenta o título — mas só resolve quando casa com
// EXATAMENTE UM artigo. Dois títulos iguais = ambíguo = link quebrado
// (vermelho), forçando o uso do código.
//
// Módulo PURO (sem React/Firebase): usado pelo cliente (src/lib/wikilink.js)
// e pelo pré-renderizador do servidor (shared/prerender.mjs) — página de
// artigo e HTML que os crawlers leem resolvem menções igual.

import { slugifyCategory } from './categories.js'
import { escapeHtml } from './site.js'

// ─── Código ──────────────────────────────────────────────────────────────────

// Slug do código: mesma regra do slug de categoria (minúsculas, sem acentos,
// hífens) — "Reino de Teste" → "reino-de-teste".
export function slugifyCode(title) {
  return slugifyCategory(String(title ?? ''))
}

export function generateCode(title) {
  return slugifyCode(title)
}

// Formato aceito: slug de até 64 caracteres (o slugify já garante o padrão;
// a checagem cobre códigos escritos à mão ou vindos de arquivo importado).
export function isValidCode(code) {
  return typeof code === 'string' && code.length > 0 && code.length <= 64 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code)
}

// Devolve `base` se estiver livre, senão `base-2`, `base-3`…
// `usedCodes` deve ser só dos OUTROS artigos (o chamador filtra o próprio).
export function uniqueCode(base, usedCodes = []) {
  const used = new Set(usedCodes.map(c => String(c ?? '').toLowerCase()).filter(Boolean))
  const root = base || 'artigo'
  if (!used.has(root)) return root
  let n = 2
  while (used.has(`${root}-${n}`)) n += 1
  return `${root}-${n}`
}

// ─── Índice e resolução de menções ───────────────────────────────────────────
// Ordem: 1) código (case-insensitive) → 2) título (só se único) → 3) quebrado.

// Índice reutilizável quando há muitas menções para resolver (páginas de
// backlinks, links quebrados, etc.). Evita remontar os mapas a cada menção.
export function buildArticleIndex(articles = []) {
  const byCode  = new Map()
  const byTitle = new Map()

  for (const a of articles || []) {
    if (a?.code) {
      const k = String(a.code).toLowerCase()
      if (!byCode.has(k)) byCode.set(k, a) // código duplicado: o primeiro vence
    }
    if (a?.title) {
      const k = String(a.title).toLowerCase()
      const group = byTitle.get(k)
      if (group) group.push(a)
      else byTitle.set(k, [a])
    }
  }

  return { byCode, byTitle }
}

// `index` pode ser o objeto devolvido por buildArticleIndex OU a lista de
// artigos (atalho para quem só tem a lista em mãos).
export function resolveWikiTarget(target, index) {
  const key = String(target ?? '').toLowerCase()
  if (!key) return { article: null, ambiguous: false }

  const idx = index && index.byCode && index.byTitle
    ? index
    : buildArticleIndex(index || [])

  let article = idx.byCode.get(key) || null
  let ambiguous = false

  if (!article) {
    const group = idx.byTitle.get(key)
    if (group && group.length === 1) article = group[0]
    else if (group && group.length > 1) ambiguous = true
  }

  return { article, ambiguous }
}

// Lista as menções cruas de um HTML: [{ target, custom }].
export function extractWikiLinks(html) {
  const out = []
  const re = /\[\[([^\]]+)\]\]/g
  let m
  while ((m = re.exec(String(html ?? '')))) {
    const raw = m[1]
    const sep = raw.indexOf('|')
    const target = (sep === -1 ? raw : raw.slice(0, sep)).trim()
    const custom = sep === -1 ? null : raw.slice(sep + 1).trim()
    if (target) out.push({ target, custom })
  }
  return out
}

export function parseWikiLinks(html, articles = []) {
  const index = buildArticleIndex(articles)

  return String(html ?? '').replace(/\[\[([^\]]+)\]\]/g, (match, raw) => {
    const sep = raw.indexOf('|')
    const target = (sep === -1 ? raw : raw.slice(0, sep)).trim()
    const custom = sep === -1 ? null : raw.slice(sep + 1).trim()
    if (!target) return escapeHtml(match)

    const { article, ambiguous } = resolveWikiTarget(target, index)

    if (!article) {
      const label = custom || target
      const hint = ambiguous
        ? `'${label}' é ambíguo — dois artigos com esse título; mencione pelo código de um deles`
        : `Artigo '${label}' não existe ainda`
      return `<span class="wiki-link-broken" title="${escapeHtml(hint)}">${escapeHtml(label)}</span>`
    }

    const text = custom || article.title
    return `<a href="/article/${escapeHtml(article.id)}" class="wiki-link">${escapeHtml(text)}</a>`
  })
}
