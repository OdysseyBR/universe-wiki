// ─── Pré-renderiza a home no build ───────────────────────────────────────────
// Roda logo após o `vite build` (ver package.json). Injeta na home o conteúdo
// real (artigos recentes + categorias) e os metadados corretos, para que um
// crawler que não executa JavaScript enxergue o site ao chegar em "/".
//
// Se qualquer coisa falhar (sem rede, sem env, Firestore fora do ar), o script
// apenas avisa e NÃO derruba o build — o index.html fica como o Vite gerou.

import { readFile, writeFile } from 'node:fs/promises'
import { getPublishedArticles, getCategories, getUniverses } from '../shared/firestore.mjs'
import { mergeCategories } from '../shared/categories.js'
import { renderHome, buildDocument } from '../shared/prerender.mjs'

const TARGET = new URL('../dist/index.html', import.meta.url)

try {
  const shell = await readFile(TARGET, 'utf8')
  if (!shell.includes('<div id="root">')) throw new Error('index.html sem #root')

  // Só artigos publicados entram na home pré-renderizada (rascunhos ficam de fora).
  const [articles, customCats, universes] = await Promise.all([
    getPublishedArticles(), getCategories(), getUniverses(),
  ])
  const categories = mergeCategories(customCats)

  const rendered = renderHome({ articles, categories, universes })
  await writeFile(TARGET, buildDocument(shell, rendered), 'utf8')

  console.log(
    `[prerender-home] ok — ${articles.length} artigo(s), ${categories.length} categoria(s) no index.html`
  )
} catch (err) {
  console.warn(`[prerender-home] pulado: ${err.message}`)
}
