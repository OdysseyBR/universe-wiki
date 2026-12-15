// ─── /api/llms — índice em Markdown para IAs ───────────────────────────────
// Rotas: /llms.txt (índice com links) e /llms-full.txt (texto completo).
// Formato descrito em llmstxt.org — é o ponto de entrada que IAs como
// ChatGPT, Claude e Perplexity usam para descobrir o conteúdo do site.

import { getPublishedArticles, getCategories, getUniverses } from '../shared/firestore.mjs'
import { mergeCategories } from '../shared/categories.js'
import {
  SITE_URL, SITE_NAME, SITE_TAGLINE, DEFAULT_DESCRIPTION,
  stripHtml, truncate,
} from '../shared/prerender.mjs'

async function load() {
  // Apenas artigos publicados — rascunhos não são divulgados para IAs.
  const [articles, customCats, universes] = await Promise.all([
    getPublishedArticles(), getCategories(), getUniverses(),
  ])
  return { articles, categories: mergeCategories(customCats), universes }
}

function byUpdated(articles) {
  return [...articles].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
}

function header(full) {
  return [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_TAGLINE}.`,
    '',
    DEFAULT_DESCRIPTION,
    '',
    '- [Página inicial](' + SITE_URL + '/)',
    '- [Todas as páginas](' + SITE_URL + '/special/all)',
    '- [Linha do tempo](' + SITE_URL + '/timeline)',
    '- [Mapas](' + SITE_URL + '/maps)',
    '- [Glossário](' + SITE_URL + '/glossary)',
    '- [Sobre a Wiki](' + SITE_URL + '/about)',
    '- [Sitemap XML](' + SITE_URL + '/sitemap.xml)',
    full ? '- [Índice de artigos (llms.txt)](' + SITE_URL + '/llms.txt)'
         : '- [Texto completo dos artigos (llms-full.txt)](' + SITE_URL + '/llms-full.txt)',
    '',
    'Todas as páginas são HTML estático (funcionam sem JavaScript) e podem ser',
    'lidas diretamente com um simples GET.',
    '',
  ].join('\n')
}

function categoriesSection(categories, articles) {
  const lines = ['## Categorias', '']
  for (const c of categories) {
    const n = articles.filter(a => a.category === c.id).length
    lines.push(`- [${c.label}](${SITE_URL}/category/${c.id}) — ${n} ${n === 1 ? 'artigo' : 'artigos'}`)
  }
  lines.push('')
  return lines.join('\n')
}

function articlesIndex(articles) {
  const lines = [`## Artigos (${articles.length})`, '']
  for (const a of articles) {
    const summary = a.summary ? truncate(stripHtml(a.summary), 180) : ''
    lines.push(`- [${a.title}](${SITE_URL}/article/${a.id})${summary ? `: ${summary}` : ''}`)
  }
  lines.push('')
  return lines.join('\n')
}

function fullText(articles, universes) {
  const parts = ['## Conteúdo dos artigos', '']
  for (const a of articles) {
    parts.push(`### ${a.title}`)
    parts.push('')
    parts.push(`URL: ${SITE_URL}/article/${a.id}`)
    if (a.summary) parts.push(`Resumo: ${stripHtml(a.summary)}`)
    parts.push('')
    const text = stripHtml(a.content)
    if (text) {
      parts.push(text)
      parts.push('')
    }
    parts.push('---')
    parts.push('')
  }
  return parts.join('\n')
}

export default async function handler(req, res) {
  try {
    const url = req.url || ''
    const full = Boolean((req.query && req.query.full)) || url.includes('llms-full')
    const { articles, categories, universes } = await load()

    const body = [
      header(full),
      categoriesSection(categories, articles),
      full ? fullText(byUpdated(articles), universes) : articlesIndex(byUpdated(articles)),
    ].join('\n')

    res.status(200)
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600')
    res.end(body)
  } catch (err) {
    console.error('[api/llms]', err)
    res.status(500).send('# Erro ao gerar o índice')
  }
}
