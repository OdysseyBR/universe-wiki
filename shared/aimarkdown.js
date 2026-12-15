// ─── Markdown seguro para respostas da IA ────────────────────────────────────
// Módulo PURO. Converte um subconjunto de Markdown (títulos, parágrafos,
// listas, negrito, itálico, código, links http(s)/internos) em HTML, e resolve
// as citações [[codigo]] usando o MESMO resolvedor de menções da wiki.
//
// Segurança: TODO texto do modelo é escapado antes de virar HTML; links só
// aceitam http(s):// ou caminhos internos começando com "/" (nunca javascript:).
// Usado pela página /ask (site), por testes e pelo app mobile.

import { buildArticleIndex, resolveWikiTarget } from './wikilink.js'
import { escapeHtml } from './site.js'

const STASH_RE = /\u0000(\d+)\u0000/g

// Renderiza o texto de UMA linha/trecho (sem blocos).
export function renderInline(raw, index) {
  const tokens = []
  const stash = (html) => {
    const id = tokens.length
    tokens.push(html)
    return `\u0000${id}\u0000`
  }

  let text = String(raw ?? '')

  // 1) Menções [[codigo]] / [[codigo|texto]] — resolvidas contra os artigos
  text = text.replace(/\[\[([^\]]+)\]\]/g, (match, inner) => {
    const sep = inner.indexOf('|')
    const target = (sep === -1 ? inner : inner.slice(0, sep)).trim()
    const custom = sep === -1 ? null : inner.slice(sep + 1).trim()
    if (!target) return match
    const { article, ambiguous } = resolveWikiTarget(target, index)
    if (!article) {
      const label = custom || target
      const hint = ambiguous
        ? `'${label}' é ambíguo — mencione pelo código de um dos artigos`
        : `Artigo '${label}' não existe na wiki`
      return stash(`<span class="wiki-link-broken" title="${escapeHtml(hint)}">${escapeHtml(label)}</span>`)
    }
    return stash(`<a href="/article/${escapeHtml(article.id)}" class="wiki-link">${escapeHtml(custom || article.title)}</a>`)
  })

  // 2) Escapa o restante (barreira anti-XSS)
  text = escapeHtml(text)

  // 3) Código inline `...` (já escapado; guardado antes dos outros marcadores)
  text = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${code}</code>`))

  // 4) Links Markdown [texto](url) — só http(s) ou caminho interno
  text = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
    const external = /^https?:\/\//i.test(href)
    const internal = /^\/(?!\/)/.test(href)
    if (!external && !internal) return match
    return stash(`<a href="${href}" class="wiki-link"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`)
  })

  // 5) Ênfase
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
  text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  text = text.replace(/(^|[^\w_])_([^_\n]+)_(?=[^\w_]|$)/g, '$1<em>$2</em>')

  // 6) Restaura os trechos guardados (podem estar dentro de <strong> etc.)
  let out = text
  for (let pass = 0; pass < 3 && out.includes('\u0000'); pass++) {
    out = out.replace(STASH_RE, (match, n) => tokens[Number(n)] ?? '')
  }
  return out
}

function isBlockStart(trimmed) {
  return /^(#{1,6}\s|```|>|[-*•]\s|\d+[.)]\s)/.test(trimmed) ||
    /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)
}

// Converte a resposta completa (Markdown) em HTML seguro.
export function renderAssistantMarkdown(markdown, articles = []) {
  const src = String(markdown ?? '').replace(/\r\n?/g, '\n')
  if (!src.trim()) return ''
  const index = buildArticleIndex(Array.isArray(articles) ? articles : [])
  const lines = src.split('\n')
  const out = []
  let i = 0

  while (i < lines.length) {
    const trimmed = lines[i].trim()
    if (!trimmed) { i++; continue }

    // Bloco de código ```
    if (trimmed.startsWith('```')) {
      const code = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        code.push(lines[i])
        i++
      }
      i++ // fecha
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
      continue
    }

    // Título
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      const level = heading[1].length <= 2 ? 3 : 4
      out.push(`<h${level}>${renderInline(heading[2], index)}</h${level}>`)
      i++
      continue
    }

    // Separador
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr>')
      i++
      continue
    }

    // Listas (com ou sem linha em branco entre itens)
    const isUl = /^[-*•]\s+/.test(trimmed)
    const isOl = /^\d+[.)]\s+/.test(trimmed)
    if (isUl || isOl) {
      const items = []
      while (i < lines.length) {
        const t = lines[i].trim()
        if (!t) {
          const next = (lines[i + 1] || '').trim()
          const nextSame = isUl ? /^[-*•]\s+/.test(next) : /^\d+[.)]\s+/.test(next)
          if (!nextSame) break
          i++
          continue
        }
        const m = isUl ? t.match(/^[-*•]\s+(.*)$/) : t.match(/^\d+[.)]\s+(.*)$/)
        if (!m) break
        items.push(`<li>${renderInline(m[1], index)}</li>`)
        i++
      }
      out.push(isUl ? `<ul>${items.join('')}</ul>` : `<ol>${items.join('')}</ol>`)
      continue
    }

    // Citação
    if (trimmed.startsWith('>')) {
      const quote = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quote.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      out.push(`<blockquote><p>${quote.map(l => renderInline(l, index)).join('<br>')}</p></blockquote>`)
      continue
    }

    // Parágrafo (linhas seguidas até uma linha vazia ou início de bloco)
    const para = [trimmed]
    i++
    while (i < lines.length) {
      const t = lines[i].trim()
      if (!t || isBlockStart(t)) break
      para.push(t)
      i++
    }
    out.push(`<p>${para.map(l => renderInline(l, index)).join('<br>')}</p>`)
  }

  return out.join('\n')
}

// Texto puro aproximado (para copiar/colar ou resumos) — remove marcações.
export function assistantMarkdownToText(markdown) {
  return String(markdown ?? '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`>#]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
