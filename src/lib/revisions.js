// ─── Snapshots de revisão ───────────────────────────────────────────────────
// Define QUAIS campos de um artigo entram no histórico de versões e converte
// um documento de revisão de volta para os dados editáveis do artigo.

export const REVISION_FIELDS = [
  'title', 'summary', 'category', 'universe', 'code', 'tags', 'content',
  'infobox', 'infoboxImages', 'infoboxAudio', 'richLists',
  'timeline', 'relations', 'family', 'status',
]

export function articleSnapshot(article = {}) {
  const out = {}
  for (const key of REVISION_FIELDS) {
    if (article[key] !== undefined) out[key] = article[key]
  }
  return out
}

// Documento salvo em articles/{id}/revisions/{revId} → dados do artigo.
// Ignora os metadados da própria revisão (savedAt, savedBy, id).
export function revisionToData(revision = {}) {
  return articleSnapshot(revision)
}

export function sameSnapshot(a, b) {
  return JSON.stringify(articleSnapshot(a)) === JSON.stringify(articleSnapshot(b))
}
