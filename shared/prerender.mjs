// ─── Pré-renderização de páginas para crawlers ──────────────────────────────
// Módulo PURO (sem React, sem Firebase SDK): gera o HTML que os crawlers do
// Google e das IAs leem. O React sobrescreve o conteúdo de <div id="root">
// assim que carrega — o usuário não vê diferença, mas um robô que não
// executa JavaScript enxerga o artigo inteiro, com links navegáveis.
//
// Usado por: api/page.js (runtime), scripts/prerender-home.mjs (build).

import { DEFAULT_CATEGORIES } from './categories.js'
import { mergeUniverses, getUniverseLabel } from './universes.js'
import {
  SITE_URL, SITE_NAME, SITE_TAGLINE, DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE, DEFAULT_ROBOTS, NOINDEX_ROBOTS,
} from './site.js'

// Reexportados para quem importa de prerender.mjs (funções em /api).
export {
  SITE_URL, SITE_NAME, SITE_TAGLINE, DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE, DEFAULT_ROBOTS, NOINDEX_ROBOTS,
}

const SEO_START = '<!-- SEO_DYNAMIC_START -->'
const SEO_END   = '<!-- SEO_DYNAMIC_END -->'
const ROOT_TAG  = '<div id="root"></div>'

// ─── Util ────────────────────────────────────────────────────────────────────

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>',
  '&quot;': '"', '&#39;': "'", '&apos;': "'", '&mdash;': '—',
  '&ndash;': '–', '&hellip;': '…',
}

export function stripHtml(html) {
  return String(html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|#39|apos);/g, m => ENTITIES[m] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function truncate(text, n = 160) {
  const t = String(text || '')
  if (t.length <= n) return t
  return t.slice(0, n).replace(/\s+\S*$/, '') + '…'
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function formatDateBr(date) {
  const d = date instanceof Date ? date : new Date(date)
  if (isNaN(d)) return ''
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
}

export function iso(date) {
  const d = date instanceof Date ? date : new Date(date)
  return isNaN(d) ? '' : d.toISOString()
}

// Converte [[Título]] em <a href="/article/id"> — mesma regra do cliente
// (src/lib/wikilink.js). Títulos inexistentes viram texto simples.
export function parseWikiLinks(html, articles = []) {
  const titleMap = {}
  articles.forEach(a => { if (a.title) titleMap[a.title.toLowerCase()] = a.id })
  return String(html ?? '').replace(/\[\[([^\]]+)\]\]/g, (match, title) => {
    const key = title.trim().toLowerCase()
    const id = titleMap[key]
    return id
      ? `<a href="/article/${id}" class="wiki-link">${escapeHtml(title.trim())}</a>`
      : `<span class="wiki-link-broken">${escapeHtml(title.trim())}</span>`
  })
}

// ─── Bloco de metadados (título, description, OG, JSON-LD) ───────────────────

export function seoBlock(seo) {
  const {
    title, description = DEFAULT_DESCRIPTION, canonical = SITE_URL,
    robots = DEFAULT_ROBOTS, type = 'website', image = DEFAULT_OG_IMAGE,
    imageAlt = SITE_NAME, jsonld = null, published = '', modified = '',
    section = '',
  } = seo

  const t = escapeHtml(title)
  const d = escapeHtml(truncate(description, 300))
  const u = escapeHtml(canonical)
  const img = escapeHtml(image)

  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${u}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `<meta property="og:locale" content="pt_BR" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${u}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${img}" />`,
  ]

  if (type === 'article') {
    if (published) tags.push(`<meta property="article:published_time" content="${escapeHtml(published)}" />`)
    if (modified)  tags.push(`<meta property="article:modified_time" content="${escapeHtml(modified)}" />`)
    if (section)   tags.push(`<meta property="article:section" content="${escapeHtml(section)}" />`)
  }

  if (jsonld) {
    tags.push(`<script type="application/ld+json">${JSON.stringify(jsonld)}</script>`)
  }

  return tags.join('\n    ')
}

export function injectSeo(html, seo) {
  const block = seoBlock(seo)
  const i = html.indexOf(SEO_START)
  const j = html.indexOf(SEO_END)
  if (i !== -1 && j > i) {
    return html.slice(0, i + SEO_START.length) + '\n    ' + block + '\n    ' + html.slice(j)
  }
  // Fallback: shell sem os marcadores (ex: HTML de outra build).
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/i, '')
  return out.replace('</head>', `  ${block}\n  </head>`)
}

export function injectRoot(html, rootHtml) {
  const open = html.indexOf('<div id="root">')
  if (open === -1) return html.replace('</body>', `<div id="root">${rootHtml}</div></body>`)

  // Localiza o </div> de FECHAMENTO desse #root contando divs aninhadas.
  // Assim funciona tanto com shell vazio quanto com #root já pré-renderizado
  // (ex: o index.html da build traz a home injetada) — nunca duplica a raiz.
  const contentStart = open + '<div id="root">'.length
  const re = /<div\b|<\/div>/g
  re.lastIndex = contentStart
  let depth = 1
  let end = -1
  let m
  while ((m = re.exec(html))) {
    if (m[0] === '</div>') {
      depth -= 1
      if (depth === 0) { end = m.index; break }
    } else {
      depth += 1
    }
  }
  if (end === -1) return html.replace('</body>', `<div id="root">${rootHtml}</div></body>`)
  return html.slice(0, contentStart) + rootHtml + html.slice(end)
}

// ─── Página de artigo ────────────────────────────────────────────────────────

function infoboxHtml(article) {
  const rows = (article.infobox || []).filter(r => r.label || r.value)
  const images = (article.infoboxImages || []).filter(Boolean)
  const has = images.length || rows.length || article.infoboxAudio
  if (!has) return ''

  const parts = [`<aside class="infobox">`, `<div class="infobox-title">${escapeHtml(article.title)}</div>`]

  for (const src of images) {
    parts.push(`<div style="padding:4px"><img src="${escapeHtml(src)}" alt="${escapeHtml(article.title)}" style="width:100%;height:auto" /></div>`)
  }

  if (article.infoboxAudio) {
    parts.push(`<div class="border-t border-wiki-border px-2 py-2"><p class="text-xs text-wiki-text-muted mb-1">Áudio</p><audio controls src="${escapeHtml(article.infoboxAudio)}" style="width:100%"></audio></div>`)
  }

  if (rows.length) {
    parts.push('<table class="w-full text-xs"><tbody>')
    for (const row of rows) {
      if (row.type === 'section') {
        parts.push(`<tr><td colspan="2" class="px-2 py-1 font-bold text-wiki-navy border border-wiki-border bg-wiki-bg-infobox">${escapeHtml(row.label || '')}</td></tr>`)
      } else {
        parts.push(
          `<tr><th class="px-2 py-1 border border-wiki-border bg-wiki-bg-sidebar text-right align-top font-semibold" style="width:40%">${row.type === 'sub' ? '<span class="mr-1">•</span>' : ''}${escapeHtml(row.label || '')}</th>` +
          `<td class="px-2 py-1 border border-wiki-border align-top">${escapeHtml(row.value || '')}</td></tr>`
        )
      }
    }
    parts.push('</tbody></table>')
  }

  parts.push('</aside>')
  return parts.join('')
}

function richListsHtml(lists) {
  if (!lists?.length) return ''
  const blocks = []
  for (const list of lists) {
    const columns = list.columns || []
    const rows = list.rows || []
    if (!columns.length) continue
    let t = '<div class="overflow-x-auto" style="margin-top:1.5rem">'
    if (list.title) {
      t += `<h3 class="font-sans font-bold text-wiki-charcoal border-b-2 border-wiki-navy pb-1 mb-0 text-base">${escapeHtml(list.title)}</h3>`
    }
    t += '<table class="w-full border-collapse text-sm"><thead><tr>'
    for (const col of columns) t += `<th class="bg-wiki-navy text-white px-3 py-2 border border-wiki-border text-left font-semibold whitespace-nowrap">${escapeHtml(col.name || '')}</th>`
    t += '</tr></thead><tbody>'
    rows.forEach((row, ri) => {
      const cells = row.cells || []
      t += `<tr class="${ri % 2 === 0 ? 'bg-white' : 'bg-wiki-bg-sidebar'}">`
      columns.forEach((col, ci) => {
        const v = cells[ci] || ''
        t += `<td class="px-3 py-2 border border-wiki-border align-middle">` +
          (col.type === 'image' && v ? `<img src="${escapeHtml(v)}" alt="" style="height:32px;width:auto;object-fit:contain" />` : escapeHtml(v)) +
          '</td>'
      })
      t += '</tr>'
    })
    t += '</tbody></table></div>'
    blocks.push(t)
  }
  return blocks.join('')
}

export function renderArticle({ article, articles = [], categories = [], universes = [], canonical }) {
  const cat = categories.find(c => c.id === article.category) || { id: article.category, label: article.category }
  const universeLabel = getUniverseLabel(article.universe, mergeUniverses(universes))
  const content = article.content
    ? parseWikiLinks(article.content, articles)
    : '<p class="text-wiki-text-muted italic">Sem conteúdo ainda.</p>'
  const plain = stripHtml(article.content)
  const description = article.summary || truncate(plain, 200)
  const image = (article.infoboxImages || []).find(Boolean) || DEFAULT_OG_IMAGE
  const url = canonical || `${SITE_URL}/article/${article.id}`

  const crumbs = [
    `<a href="/" class="wiki-link">Início</a>`,
    `<a href="/category/${escapeHtml(cat.id)}" class="wiki-link">${escapeHtml(cat.label)}</a>`,
    `<span class="text-wiki-charcoal font-medium">${escapeHtml(article.title)}</span>`,
  ].join('<span aria-hidden="true"> › </span>')

  const metaBits = [
    `<span><a href="/category/${escapeHtml(cat.id)}" class="wiki-link">${escapeHtml(cat.label)}</a></span>`,
  ]
  if (universeLabel) metaBits.push(`<span class="px-2 py-0.5 rounded font-semibold uppercase tracking-wide border bg-wiki-teal/10 border-wiki-teal/30 text-wiki-teal">${escapeHtml(universeLabel)}</span>`)
  for (const tag of article.tags || []) metaBits.push(`<span class="category-tag">#${escapeHtml(tag)}</span>`)
  if (article.updatedAt) metaBits.push(`<time datetime="${iso(article.updatedAt)}">Atualizado em ${formatDateBr(article.updatedAt)}</time>`)

  const root = [
    '<div class="animate-fade-in">',
    `  <nav class="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 text-xs text-wiki-text-muted flex-wrap flex">${crumbs}</nav>`,
    '  <div class="p-5 max-w-4xl">',
    `    <h1 class="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-4">${escapeHtml(article.title)}</h1>`,
    `    <div class="flex items-center gap-3 text-xs text-wiki-text-muted mb-4 flex-wrap">${metaBits.join('')}</div>`,
    infoboxHtml(article),
    article.summary
      ? `    <p class="text-sm text-wiki-text leading-relaxed mb-4 italic border-l-4 border-wiki-teal pl-3 bg-wiki-bg-infobox py-2 pr-3">${escapeHtml(article.summary)}</p>`
      : '',
    `    <div class="wiki-content clearfix">${content}</div>`,
    richListsHtml(article.richLists),
    article.createdAt
      ? `    <div class="mt-8 pt-4 border-t border-wiki-border text-xs text-wiki-text-muted clear-both">Esta página foi criada em ${formatDateBr(article.createdAt)}.</div>`
      : '',
    '  </div>',
    '</div>',
  ].filter(Boolean).join('\n')

  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: article.title,
        description: truncate(description, 300),
        url,
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        image,
        articleSection: cat.label,
        keywords: (article.tags || []).join(', '),
        datePublished: iso(article.createdAt) || undefined,
        dateModified: iso(article.updatedAt) || undefined,
        inLanguage: 'pt-BR',
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: SITE_URL,
          logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo-black.svg` },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: cat.label, item: `${SITE_URL}/category/${cat.id}` },
          { '@type': 'ListItem', position: 3, name: article.title, item: url },
        ],
      },
    ],
  }

  return {
    status: 200,
    root,
    seo: {
      title: `${article.title} · ${SITE_NAME}`,
      description,
      canonical: url,
      type: 'article',
      image,
      imageAlt: article.title,
      published: iso(article.createdAt),
      modified: iso(article.updatedAt),
      section: cat.label,
      jsonld,
    },
  }
}

// ─── Página de categoria ─────────────────────────────────────────────────────

export function renderCategory({ category, articles = [], categories = [], universes = [], canonical }) {
  const list = articles
    .filter(a => a.category === category.id)
    .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'))
  const url = canonical || `${SITE_URL}/category/${category.id}`
  const description = `${list.length} ${list.length === 1 ? 'artigo' : 'artigos'} na categoria ${category.label} da ${SITE_NAME}.`

  const items = list.map(a => {
    const universe = getUniverseLabel(a.universe, mergeUniverses(universes))
    return [
      '<li class="flex items-start gap-2 py-2 text-sm border-t border-wiki-border/50">',
      `  <div class="flex-1 min-w-0">`,
      `    <a href="/article/${escapeHtml(a.id)}" class="wiki-link font-medium">${escapeHtml(a.title)}</a>`,
      universe ? `    <span class="ml-2 text-xs bg-wiki-teal/10 border border-wiki-teal/25 text-wiki-teal px-1.5 py-0.5 rounded font-medium">${escapeHtml(universe)}</span>` : '',
      a.summary ? `    <span class="text-wiki-text-muted ml-2 text-xs">— ${escapeHtml(a.summary)}</span>` : '',
      '  </div>',
      '</li>',
    ].filter(Boolean).join('')
  }).join('')

  const root = [
    '<div class="animate-fade-in">',
    `  <nav class="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 text-xs text-wiki-text-muted flex">${`<a href="/" class="wiki-link">Início</a><span aria-hidden="true"> › </span><span class="text-wiki-charcoal font-medium">${escapeHtml(category.label)}</span>`}</nav>`,
    '  <div class="p-5 max-w-4xl">',
    `    <h1 class="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-4">${escapeHtml(category.label)}</h1>`,
    `    <p class="text-sm text-wiki-text-muted mb-5 italic">${list.length} ${list.length === 1 ? 'artigo' : 'artigos'} nesta categoria</p>`,
    `    <ul class="space-y-0">${items || `<li class="text-sm text-wiki-text-muted italic py-4">Nenhum artigo nesta categoria ainda.</li>`}</ul>`,
    '  </div>',
    '</div>',
  ].join('\n')

  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: category.label,
        description,
        url,
        inLanguage: 'pt-BR',
        isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: category.label, item: url },
        ],
      },
    ],
  }

  return {
    status: 200,
    root,
    seo: { title: `${category.label} · ${SITE_NAME}`, description, canonical: url, jsonld },
  }
}

// ─── Página inicial (gerada no build) ────────────────────────────────────────

export function renderHome({ articles = [], categories = [], universes = [], canonical = `${SITE_URL}/` }) {
  const recent = [...articles]
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 15)

  const items = recent.map((a, i) => {
    const universe = getUniverseLabel(a.universe, mergeUniverses(universes))
    return [
      `<li class="flex items-start gap-2 py-2 text-sm ${i !== 0 ? 'border-t border-wiki-border/50' : ''}">`,
      `  <div class="flex-1 min-w-0">`,
      `    <a href="/article/${escapeHtml(a.id)}" class="wiki-link font-medium">${escapeHtml(a.title)}</a>`,
      universe ? `    <span class="ml-2 text-xs bg-wiki-teal/10 border border-wiki-teal/25 text-wiki-teal px-1.5 py-0.5 rounded font-medium">${escapeHtml(universe)}</span>` : '',
      a.summary ? `    <span class="text-wiki-text-muted ml-2 text-xs">— ${escapeHtml(a.summary)}</span>` : '',
      '  </div>',
      '</li>',
    ].filter(Boolean).join('')
  }).join('')

  const catItems = categories.map(c =>
    `<li><a href="/category/${escapeHtml(c.id)}" class="flex items-center gap-2 px-3 py-2 text-sm text-wiki-link hover:bg-wiki-bg-sidebar"><span>${escapeHtml(c.label)}</span></a></li>`
  ).join('')

  const root = [
    '<div class="p-6 max-w-4xl animate-fade-in">',
    '  <div class="border-b border-wiki-border pb-3 mb-5">',
    `    <h1 class="text-2xl font-bold text-wiki-charcoal font-sans">Bem-vindo ao ${SITE_NAME}</h1>`,
    `    <p class="text-sm text-wiki-text-muted mt-1">A enciclopédia do universo literário — ${articles.length} ${articles.length === 1 ? 'artigo publicado' : 'artigos publicados'}</p>`,
    '  </div>',
    '  <div class="border border-wiki-border bg-wiki-bg-infobox p-4 mb-5 text-sm">',
    '    <p class="text-wiki-text leading-relaxed">Este wiki documenta o universo literário criado pelo autor — um mundo realista com múltiplas histórias que abrangem temas como ciência, política, cultura e muito mais. Use o menu lateral para navegar pelas categorias ou a busca para encontrar artigos específicos.</p>',
    '  </div>',
    '  <h2 class="text-lg font-bold text-wiki-charcoal border-b border-wiki-border pb-1 mb-3 font-sans">Atualizados recentemente</h2>',
    `  <ul class="space-y-0">${items || '<li class="text-sm text-wiki-text-muted italic py-4">Nenhum artigo ainda.</li>'}</ul>`,
    '  <h2 class="text-lg font-bold text-wiki-charcoal border-b border-wiki-border pb-1 mb-3 mt-8 font-sans">Categorias</h2>',
    `  <ul class="border border-wiki-border divide-y divide-wiki-border">${catItems}</ul>`,
    '</div>',
  ].join('\n')

  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: SITE_NAME,
        alternateName: SITE_TAGLINE,
        url: SITE_URL,
        inLanguage: 'pt-BR',
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebPage',
        name: `${SITE_NAME} — ${SITE_TAGLINE}`,
        description: DEFAULT_DESCRIPTION,
        url: canonical,
        inLanguage: 'pt-BR',
      },
    ],
  }

  return {
    status: 200,
    root,
    seo: {
      title: `${SITE_NAME} — ${SITE_TAGLINE}`,
      description: DEFAULT_DESCRIPTION,
      canonical,
      jsonld,
    },
  }
}

// ─── 404 ─────────────────────────────────────────────────────────────────────

export function renderNotFound({ canonical = SITE_URL }) {
  const root = [
    '<div class="p-6 text-center">',
    '  <p class="text-wiki-text-muted mb-3 italic">Página não encontrada.</p>',
    `  <a href="/" class="wiki-link text-sm">← Voltar ao início</a>`,
    '</div>',
  ].join('')

  return {
    status: 404,
    root,
    seo: {
      title: `Página não encontrada · ${SITE_NAME}`,
      description: 'A página solicitada não existe.',
      canonical,
      robots: NOINDEX_ROBOTS,
      jsonld: null,
    },
  }
}

// ─── Montagem final do documento ─────────────────────────────────────────────

export function buildDocument(shell, rendered) {
  return injectRoot(injectSeo(shell, rendered.seo), rendered.root)
}
