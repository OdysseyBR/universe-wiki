// ─── Dados da wiki no app (leitura pública + relatos) ────────────────────────
// Mesma lógica do site (src/lib/db.js): rascunhos NUNCA entram nas listas,
// busca, linha do tempo, mapas ou glossário do app. Tudo passa por isPublished.

import { isPublished } from '../../../shared/articles.js'
import { mergeCategories } from '../../../shared/categories.js'
import { mergeUniverses } from '../../../shared/universes.js'
import { validateReportInput } from '../../../shared/reports.js'
import { toDate } from '../../../shared/time.js'
import { CACHE_TTL } from './config.js'
import { cachedLoad } from './cache.js'
import { restGetDocument, restListDocuments, restCreateReport } from './firestoreRest.js'

const KEYS = {
  articles: 'articles',
  categories: 'categories',
  universes: 'universes',
  maps: 'maps',
  article: (id) => `article:${id}`,
}

function byUpdatedDesc(a, b) {
  const at = toDate(a?.updatedAt)?.getTime() || 0
  const bt = toDate(b?.updatedAt)?.getTime() || 0
  return bt - at
}

function byCreatedDesc(a, b) {
  return (toDate(b?.createdAt)?.getTime() || 0) - (toDate(a?.createdAt)?.getTime() || 0)
}

// Artigos publicados (rascunhos filtrados), mais recentes primeiro.
export function fetchPublishedArticles({ force = false } = {}) {
  return cachedLoad(KEYS.articles, CACHE_TTL.articles, async () => {
    const docs = await restListDocuments('articles')
    return docs.filter(isPublished).sort(byUpdatedDesc)
  }, { force })
}

// Categorias padrão + customizadas salvas no Firestore.
export function fetchCategories({ force = false } = {}) {
  return cachedLoad(KEYS.categories, CACHE_TTL.taxonomy, async () => {
    try {
      return mergeCategories(await restListDocuments('categories'))
    } catch {
      // coleção indisponível: segue com as categorias padrão do código
      return mergeCategories([])
    }
  }, { force })
}

// Universos padrão + customizados.
export function fetchUniverses({ force = false } = {}) {
  return cachedLoad(KEYS.universes, CACHE_TTL.taxonomy, async () => {
    try {
      return mergeUniverses(await restListDocuments('universes'))
    } catch {
      return mergeUniverses([])
    }
  }, { force })
}

// Mapas (imagem + marcadores em percentuais).
export function fetchMaps({ force = false } = {}) {
  return cachedLoad(KEYS.maps, CACHE_TTL.maps, async () => {
    const docs = await restListDocuments('maps')
    return docs.sort(byCreatedDesc)
  }, { force })
}

// Um artigo publicado pelo id. Rascunho ou inexistente → null.
export function fetchArticle(id, { force = false } = {}) {
  return cachedLoad(KEYS.article(id), CACHE_TTL.article, async () => {
    const doc = await restGetDocument('articles', id)
    if (!doc || !isPublished(doc)) return null
    return doc
  }, { force })
}

// Envia um relato de erro/sugestão (criação pública validada pelas regras).
export async function createReport(article, input) {
  const result = validateReportInput({
    ...input,
    articleId: article?.id,
    articleTitle: article?.title || '',
    articleCode: article?.code || '',
  })
  if (!result.ok) {
    const err = new Error(Object.values(result.errors)[0] || 'Relato inválido.')
    err.fields = result.errors
    err.code = 'invalid-argument'
    throw err
  }
  return restCreateReport({ ...result.value, status: 'open' })
}
