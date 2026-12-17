// ─── /api/sitemap — sitemap.xml gerado do Firestore ─────────────────────────
// Rota: /sitemap.xml (via rewrite no vercel.json). Lista home, categorias e
// todos os artigos, com <lastmod> baseado em updatedAt.

import { getPublishedArticles, getCategories } from '../shared/firestore.mjs'
import { mergeCategories } from '../shared/categories.js'
import { SITE_URL, escapeHtml, iso } from '../shared/prerender.mjs'

function urlEntry(loc, { lastmod, priority, changefreq } = {}) {
  const parts = [`    <loc>${escapeHtml(loc)}</loc>`]
  if (lastmod) parts.push(`    <lastmod>${lastmod}</lastmod>`)
  if (changefreq) parts.push(`    <changefreq>${changefreq}</changefreq>`)
  if (priority) parts.push(`    <priority>${priority}</priority>`)
  return `  <url>\n${parts.join('\n')}\n  </url>`
}

export default async function handler(req, res) {
  try {
    // Rascunhos ficam de fora do sitemap.
    const [articles, customCats] = await Promise.all([getPublishedArticles(), getCategories()])
    const categories = mergeCategories(customCats)

    const newest = articles.reduce((max, a) => {
      const t = new Date(a.updatedAt || 0).getTime()
      return t > max ? t : max
    }, 0)

    const entries = [
      urlEntry(`${SITE_URL}/`, {
        lastmod: newest ? new Date(newest).toISOString() : undefined,
        changefreq: 'daily',
        priority: '1.0',
      }),
      ...categories.map(c => urlEntry(`${SITE_URL}/category/${c.id}`, {
        changefreq: 'weekly',
        priority: '0.8',
      })),
      ...['/atlas', '/timeline', '/maps', '/glossary', '/special/all', '/about'].map(path =>
        urlEntry(`${SITE_URL}${path}`, { changefreq: 'weekly', priority: path === '/atlas' ? '0.7' : '0.5' })
      ),
      ...articles.map(a => urlEntry(`${SITE_URL}/article/${a.id}`, {
        lastmod: iso(a.updatedAt) || iso(a.createdAt) || undefined,
        changefreq: 'weekly',
        priority: '0.6',
      })),
    ]

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...entries,
      '</urlset>',
      '',
    ].join('\n')

    res.status(200)
    res.setHeader('Content-Type', 'application/xml; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600')
    res.end(xml)
  } catch (err) {
    console.error('[api/sitemap]', err)
    res.status(500).send('<?xml version="1.0" encoding="UTF-8"?><error/>')
  }
}
