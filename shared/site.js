// ─── Identidade do site (fonte única) ───────────────────────────────────────
// Módulo PURO, importado pelo cliente (Vite), pelas funções do Vercel (/api)
// e pelos scripts de build.

export const SITE_URL     = 'https://www.vahawiki.xyz'
export const SITE_NAME    = 'Vaha Wiki'
export const SITE_TAGLINE = 'Enciclopédia do universo literário'
export const DEFAULT_DESCRIPTION =
  'Vaha Wiki — enciclopédia do universo literário: reinos, personagens, cronologia, ' +
  'magia, runas e todos os detalhes dos mundos de Vaha, Vasória, Blackwood e Arka.'
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`
export const DEFAULT_ROBOTS   = 'index,follow,max-image-preview:large,max-snippet:-1'
export const NOINDEX_ROBOTS   = 'noindex,follow'

// Escapa texto para inserção em HTML — compartilhado entre o pré-render do
// servidor (metadados, sitemap, artigos) e o resolvedor de menções
// (shared/wikilink.js), para existir UMA única implementação da barreira
// anti-XSS. Não remover os 5 escapes: são eles que impedem injeção.
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
