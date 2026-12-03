import { useEffect } from 'react'
import {
  SITE_URL, SITE_NAME, SITE_TAGLINE, DEFAULT_DESCRIPTION, DEFAULT_ROBOTS, NOINDEX_ROBOTS,
} from '../../shared/site'

// ─── SEO dinâmico no cliente ─────────────────────────────────────────────────
// O HTML que os crawlers recebem já vem com os metadados certos (gerado no
// servidor). Este componente mantém as tags em dia NAVEGANDO pelo SPA —
// muda o <title>, a description, o canonical e o Open Graph de cada rota.
// Isso também ajuda o Google, que renderiza JavaScript.

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

export default function Seo({ title, description, path = '', noindex = false, type = 'website' }) {
  useEffect(() => {
    const fullTitle = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} — ${SITE_TAGLINE}`
    const desc = description || DEFAULT_DESCRIPTION
    const url = `${SITE_URL}${path}`
    const robots = noindex ? NOINDEX_ROBOTS : DEFAULT_ROBOTS

    document.title = fullTitle
    setMeta('name', 'description', desc)
    setMeta('name', 'robots', robots)
    setCanonical(url)

    setMeta('property', 'og:type', type)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', desc)
    setMeta('property', 'og:url', url)
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', desc)
  }, [title, description, path, noindex, type])

  return null
}
