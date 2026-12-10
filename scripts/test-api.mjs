// ─── Teste local das funções de /api e do pré-renderizador ──────────────────
// Uso:  node scripts/test-api.mjs
// Simula req/res do Vercel e valida: status, metadados, JSON-LD, links e — o
// mais importante — que NUNCA existem dois <div id="root"> no HTML gerado.

import { readFile } from 'node:fs/promises'
import pageHandler from '../api/page.js'
import sitemapHandler from '../api/sitemap.js'
import llmsHandler from '../api/llms.js'
import { renderArticle, buildDocument } from '../shared/prerender.mjs'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) {
    console.log(`  ok   ${name}`)
  } else {
    failures += 1
    console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`)
  }
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(c) { this.statusCode = c; return this },
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this },
    end(b) { this.body = b ?? this.body; return this },
    send(b) { this.body = b ?? this.body; return this },
  }
}

async function call(handler, url, query = {}) {
  const res = makeRes()
  await handler({ url, query, headers: { host: 'localhost:4173' } }, res)
  return res
}

const countRoots = html => (html.match(/id="root"/g) || []).length

console.log('\n== /api/page?route=category&slug=geografia ==')
{
  const res = await call(pageHandler, '/api/page?route=category&slug=geografia', { route: 'category', slug: 'geografia' })
  const html = res.body || ''
  check('status 200', res.statusCode === 200, `veio ${res.statusCode}`)
  check('content-type html', (res.headers['content-type'] || '').includes('text/html'))
  check('exatamente UM #root', countRoots(html) === 1, `achou ${countRoots(html)}`)
  check('titulo da categoria', html.includes('<h1') && html.includes('Geografia'))
  check('canonical', html.includes('<link rel="canonical" href="https://www.vahawiki.xyz/category/geografia"'))
  check('JSON-LD CollectionPage', html.includes('"CollectionPage"'))
  check('BreadcrumbList', html.includes('"BreadcrumbList"'))
  check('meta description', html.includes('meta name="description"'))
  check('og:image', html.includes('og-image.png'))
  check('sem marcadores vazios', !html.includes('SEO_DYNAMIC_START') || html.indexOf('SEO_DYNAMIC_START') < html.indexOf('</head>'))
}

console.log('\n== /api/page?route=category&slug=nao-existe ==')
{
  const res = await call(pageHandler, '/api/page?route=category&slug=nao-existe', { route: 'category', slug: 'nao-existe' })
  check('status 404', res.statusCode === 404, `veio ${res.statusCode}`)
  check('noindex', (res.body || '').includes('noindex'))
  check('exatamente UM #root', countRoots(res.body || '') === 1)
}

console.log('\n== /api/page?route=article&id=inexistente ==')
{
  const res = await call(pageHandler, '/api/page?route=article&id=inexistente', { route: 'article', id: 'inexistente' })
  check('status 404', res.statusCode === 404, `veio ${res.statusCode}`)
  check('exatamente UM #root', countRoots(res.body || '') === 1)
}

console.log('\n== renderArticle (artigo fictício) ==')
{
  const article = {
    id: 'teste123',
    title: 'Reino de Teste',
    category: 'reinos-e-nacoes',
    universe: 'vaha',
    summary: 'Um reino usado só para teste.',
    content: '<p>Liga a <span>[[Geografia]]</span>, a [[Inexistente]] e vai em [[reino-xpto]].</p>',
    tags: ['reino', 'teste'],
    createdAt: new Date('2024-03-10T12:00:00Z'),
    updatedAt: new Date('2025-01-05T12:00:00Z'),
    infobox: [{ label: 'Capital', value: 'Testópolis' }],
    infoboxImages: [],
    richLists: [{ title: 'Reis', columns: [{ name: 'Nome', type: 'text' }], rows: [{ cells: ['Fulano'] }] }],
  }
  const shell = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
  const allArticles = [
    article,
    { id: 'geo1', title: 'Geografia' },
    { id: 'cod1', title: 'Nome Diferente', code: 'reino-xpto' },
  ]
  const rendered = renderArticle({ article, articles: allArticles, categories: [], universes: [], canonical: undefined })
  const html = buildDocument(shell, rendered)

  check('status 200', rendered.status === 200)
  check('exatamente UM #root', countRoots(html) === 1, `achou ${countRoots(html)}`)
  check('titulo com sufixo', html.includes('<title>Reino de Teste · Vaha Wiki</title>'))
  check('canonical do artigo', html.includes('href="https://www.vahawiki.xyz/article/teste123"'))
  check('og:type article', html.includes('og:type" content="article"'))
  check('JSON-LD Article', html.includes('"@type":"Article"'))
  check('datePublished', html.includes('article:published_time'))
  check('wikilink valido vira <a>', html.includes('href="/article/'))
  check('wikilink quebrado vira span', html.includes('wiki-link-broken'))
  check('mencao POR CODIGO vira <a>', html.includes('href="/article/cod1"'))
  check('codigo exibe o titulo do artigo', html.includes('>Nome Diferente</a>'))
  check('conteudo do artigo no root', html.includes('Liga a'))
  check('infobox na raiz', html.includes('Testópolis'))
  check('richList na raiz', html.includes('Reis') && html.includes('Fulano'))
  check('breadcrumb', html.includes('BreadcrumbList'))
  check('sem marcadores SEO sobrando no head', html.indexOf('SEO_DYNAMIC_END') > html.indexOf('</title>'))
}

console.log('\n== /api/sitemap ==')
{
  const res = await call(sitemapHandler, '/sitemap.xml')
  const xml = res.body || ''
  check('status 200', res.statusCode === 200, `veio ${res.statusCode}`)
  check('content-type xml', (res.headers['content-type'] || '').includes('xml'))
  check('urlset', xml.includes('<urlset'))
  check('home no sitemap', xml.includes('<loc>https://www.vahawiki.xyz/</loc>'))
  check('categorias no sitemap', xml.includes('/category/geografia'))
  check('contagem de categorias (>=40)', (xml.match(/\/category\//g) || []).length >= 40, `achou ${((xml.match(/\/category\//g)) || []).length}`)
}

console.log('\n== /api/llms.txt ==')
{
  const res = await call(llmsHandler, '/llms.txt')
  const txt = res.body || ''
  check('status 200', res.statusCode === 200, `veio ${res.statusCode}`)
  check('content-type text', (res.headers['content-type'] || '').includes('text/plain'))
  check('cabecalho # Vaha Wiki', txt.startsWith('# Vaha Wiki'))
  check('secao Categorias', txt.includes('## Categorias'))
  check('link sitemap', txt.includes('/sitemap.xml'))
  check('>=40 categorias listadas', (txt.match(/\/category\//g) || []).length >= 40)
}

console.log('\n== /api/llms-full.txt ==')
{
  const res = await call(llmsHandler, '/llms-full.txt')
  check('status 200', res.statusCode === 200, `veio ${res.statusCode}`)
  check('secao conteudo', (res.body || '').includes('## Conteúdo dos artigos'))
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM\n' : `\n${failures} FALHA(S)\n`)
process.exit(failures === 0 ? 0 : 1)
