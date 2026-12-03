// ─── Preview local que emula os rewrites do Vercel ───────────────────────────
// Uso:  node scripts/preview-server.mjs [porta]
// Serve dist/ como estático e aplica as rewrites do vercel.json (filesystem
// vence pra "/", igual ao Vercel). Permite testar /article/:id, /category/:slug,
// /sitemap.xml e /llms*.txt EXATAMENTE como vão funcionar em produção.

import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, normalize, extname } from 'node:path'
import pageHandler from '../api/page.js'
import sitemapHandler from '../api/sitemap.js'
import llmsHandler from '../api/llms.js'

const PORT = Number(process.argv[2]) || 4180
const DIST = join(process.cwd(), 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

// Espelho das rewrites do vercel.json (ordem importa).
const REWRITES = [
  { re: /^\/article\/([^/]+)$/, dest: { handler: 'page', query: { route: 'article', id: 1 } } },
  { re: /^\/category\/([^/]+)$/, dest: { handler: 'page', query: { route: 'category', slug: 1 } } },
  { re: /^\/sitemap\.xml$/, dest: { handler: 'sitemap' } },
  { re: /^\/llms-full\.txt$/, dest: { handler: 'llms', query: { full: '1' } } },
  { re: /^\/llms\.txt$/, dest: { handler: 'llms' } },
  { re: /^\/.*$/, dest: { static: true } },
]

function makeRes(res) {
  return {
    statusCode: 200,
    _headers: {},
    status(c) { this.statusCode = c; return this },
    setHeader(k, v) { this._headers[k.toLowerCase()] = v; return this },
    end(b) {
      res.writeHead(this.statusCode, this._headers)
      res.end(b ?? '')
      return this
    },
    send(b) { return this.end(b) },
  }
}

async function serveStatic(urlPath, res) {
  const clean = decodeURIComponent(urlPath.split('?')[0])
  const rel = normalize(clean).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '')
  let file = join(DIST, rel)
  try {
    const s = await stat(file)
    if (s.isDirectory()) file = join(file, 'index.html')
  } catch {
    // SPA: qualquer rota sem arquivo estático cai no index.html (igual ao Vercel)
    file = join(DIST, 'index.html')
  }
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('404')
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = req.url || '/'
    for (const rule of REWRITES) {
      const m = url.match(rule.re)
      if (!m) continue

      if (rule.dest.static) return serveStatic(url, res)

      const query = {}
      for (const [k, v] of Object.entries(rule.dest.query || {})) {
        query[k] = typeof v === 'number' ? decodeURIComponent(m[v]) : v
      }
      const handler = rule.dest.handler === 'page' ? pageHandler
        : rule.dest.handler === 'sitemap' ? sitemapHandler
        : llmsHandler
      const apiRes = makeRes(res)
      await handler({ url, query, headers: req.headers }, apiRes)
      return
    }
  } catch (err) {
    console.error('[preview]', err)
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'text/plain' })
      res.end('500')
    }
  }
})

server.listen(PORT, () => {
  console.log(`preview (emula Vercel) em http://localhost:${PORT}/`)
})
