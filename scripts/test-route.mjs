// Testa as 3 formas de repasse de rota do Vercel (query, path original, query cheia)
import handler from '../api/page.js'

function makeRes() {
  return {
    statusCode: 200, headers: {}, body: null,
    status(c) { this.statusCode = c; return this },
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this },
    end(b) { this.body = b ?? this.body; return this },
    send(b) { this.body = b ?? this.body; return this },
  }
}

const roots = html => (html.match(/id="root"/g) || []).length
const title = html => (html.match(/<title>(.*?)<\/title>/) || [])[1]

const cases = [
  ['path original, sem query', { url: '/category/geografia' }, 200, '/category/geografia'],
  ['path original artigo 404', { url: '/article/qualquer' }, 404, '/article/qualquer'],
  ['query completa', { url: '/api/page?route=category&slug=geografia', query: { route: 'category', slug: 'geografia' } }, 200, '/category/geografia'],
  ['só query na url', { url: '/api/page?route=article&id=x' }, 404, '/article/x'],
]

let fails = 0
for (const [name, req, wantStatus, wantCanonical] of cases) {
  const res = makeRes()
  await handler({ ...req, headers: { host: 'localhost:4181' } }, res)
  const body = res.body || ''
  const oneRoot = roots(body) === 1
  const statusOk = res.statusCode === wantStatus
  const canonical = (body.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || ''
  const canonicalOk = canonical.endsWith(wantCanonical)
  const ok = oneRoot && statusOk && canonicalOk
  if (!ok) fails += 1
  console.log(`${ok ? 'ok  ' : 'FALHA'} ${name.padEnd(26)} status=${res.statusCode} roots=${roots(body)} canonical=${canonical}`)
}
console.log(fails === 0 ? 'TODOS OS CASOS PASSARAM' : `${fails} FALHA(S)`)
process.exit(fails === 0 ? 0 : 1)
