// ─── /api/page — HTML pré-renderizado para crawlers ─────────────────────────
// Rota: /article/:id e /category/:slug (via rewrites no vercel.json).
// Devolve o index.html da build com os metadados do artigo e o conteúdo
// dentro de <div id="root"> — assim um crawler que NÃO executa JavaScript
// (GPTBot, ClaudeBot, PerplexityBot…) lê o texto e segue os links.

import { readFile } from 'node:fs/promises'
import { getDocument, getPublishedArticles, getCategories, getUniverses } from '../shared/firestore.mjs'
import { mergeCategories } from '../shared/categories.js'
import { isDraft } from '../shared/articles.js'
import {
  SITE_URL, buildDocument, renderArticle, renderCategory, renderNotFound,
} from '../shared/prerender.mjs'

// O shell só muda quando há deploy — guarda em memória.
let shellCache = null

async function loadShell(req) {
  if (shellCache) return shellCache

  // 1) Disco (funciona em `vercel dev` e local, onde dist/ existe).
  try {
    const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
    if (html.includes('<div id="root">')) return (shellCache = html)
  } catch { /* segue para a rede */ }
  try {
    const html = await readFile('dist/index.html', 'utf8')
    if (html.includes('<div id="root">')) return (shellCache = html)
  } catch { /* segue para a rede */ }

  // 2) Rede: busca o index.html deste mesmo deploy.
  const proto = req.headers['x-forwarded-proto'] || 'https'
  const host  = req.headers['x-forwarded-host'] || req.headers.host || 'www.vahawiki.xyz'
  const res = await fetch(`${proto}://${host}/`, { headers: { accept: 'text/html' } })
  const html = await res.text()
  if (!res.ok || !html.includes('<div id="root">')) {
    throw new Error(`Não foi possível obter o shell HTML (${res.status})`)
  }
  return (shellCache = html)
}

function queryParam(req, name) {
  const fromQuery = req.query && req.query[name]
  if (fromQuery) return fromQuery
  try {
    return new URL(req.url, 'http://x').searchParams.get(name)
  } catch {
    return null
  }
}

// Descobre a rota testando as três formas que o Vercel pode repassar:
// 1) query string do destino do rewrite (?route=article&id=xyz)
// 2) URL original do caminho (/article/xyz — req.url pode ser a origem)
// 3) query da própria URL
function parseRoute(req) {
  const route = queryParam(req, 'route')
  const id = queryParam(req, 'id')
  const slug = queryParam(req, 'slug')
  if (route) return { route, id, slug }

  const path = (req.url || '').split('?')[0]
  let m = path.match(/^\/article\/([^/]+)$/)
  if (m) return { route: 'article', id: decodeURIComponent(m[1]) }
  m = path.match(/^\/category\/([^/]+)$/)
  if (m) return { route: 'category', slug: decodeURIComponent(m[1]) }
  return {}
}

export default async function handler(req, res) {
  try {
    const { route, id, slug } = parseRoute(req)

    let rendered

    if (route === 'article' && id) {
      const [article, articles, customCats, universes] = await Promise.all([
        getDocument('articles', id), getPublishedArticles(), getCategories(), getUniverses(),
      ])
      const canonical = `${SITE_URL}/article/${id}`
      // Rascunhos respondem 404 para crawlers (só o admin logado os vê no app).
      rendered = article && !isDraft(article)
        ? renderArticle({ article, articles, categories: mergeCategories(customCats), universes, canonical })
        : renderNotFound({ canonical })

    } else if (route === 'category' && slug) {
      const [articles, customCats, universes] = await Promise.all([
        getPublishedArticles(), getCategories(), getUniverses(),
      ])
      const categories = mergeCategories(customCats)
      const category = categories.find(c => c.id === slug)
      const canonical = `${SITE_URL}/category/${slug}`
      rendered = category
        ? renderCategory({ category, articles, categories, universes, canonical })
        : renderNotFound({ canonical })

    } else {
      rendered = renderNotFound({ canonical: `${SITE_URL}/` })
    }

    const shell = await loadShell(req)
    const html = buildDocument(shell, rendered)
    res.status(rendered.status)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    // s-maxage: o CDN guarda por 60s; stale-while-revalidate evita flash de 404
    // para quem pede de novo enquanto o CDN revalida.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300')
    res.end(html)
  } catch (err) {
    console.error('[api/page]', err)
    // Em caso de falha, devolve o shell cru (o React renderiza normalmente
    // para quem tem JS; um crawler sem JS vê a página vazia, sem quebrar).
    try {
      const shell = await loadShell(req)
      res.status(200)
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(shell)
    } catch {
      res.status(500).send('Erro ao renderizar a página.')
    }
  }
}
