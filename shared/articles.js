// ─── Estado dos artigos (fonte única) ───────────────────────────────────────
// Módulo PURO, usado pelo cliente e pelas funções do Vercel. Artigos antigos
// (sem o campo `status`) continuam sendo tratados como publicados.

export const ARTICLE_STATUSES = ['published', 'draft']

export function normalizeStatus(status) {
  return status === 'draft' ? 'draft' : 'published'
}

export function isDraft(article) {
  return article?.status === 'draft'
}

export function isPublished(article) {
  return !isDraft(article)
}

export function publishedOnly(articles) {
  return (articles || []).filter(isPublished)
}
