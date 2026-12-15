// ─── Acesso ao Firestore via REST (sem SDK do Firebase) ──────────────────────
// Usado apenas no servidor (funções do Vercel em /api e scripts de build).
// A leitura é pública — as regras do Firestore liberam `read: if true`.
// A API key abaixo é a chave PÚBLICA do app web (a mesma que vai no bundle).

import { isPublished } from './articles.js'

const API_KEY   = process.env.VITE_FIREBASE_API_KEY   || 'AIzaSyCE6fEmladFgPXAT2gWvMSQWF0obyRks_Y'
const PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'universe-wiki'

const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`

// ─── Decodificação dos valores do Firestore ──────────────────────────────────

export function decodeValue(v) {
  if (v == null) return null
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return Number(v.doubleValue)
  if ('booleanValue' in v) return v.booleanValue
  if ('timestampValue' in v) return new Date(v.timestampValue)
  if ('nullValue' in v) return null
  if ('referenceValue' in v) return v.referenceValue
  if ('geoPointValue' in v) return v.geoPointValue
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue)
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {})
  return null
}

function decodeFields(fields) {
  const out = {}
  for (const [k, v] of Object.entries(fields)) out[k] = decodeValue(v)
  return out
}

export function decodeDoc(doc) {
  if (!doc) return null
  const id = doc.name.split('/').pop()
  return { id, ...decodeFields(doc.fields || {}) }
}

// ─── Leitura ─────────────────────────────────────────────────────────────────

async function fetchJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    const err = new Error(`Firestore ${res.status}: ${body.slice(0, 300)}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

/** Lê um documento. Retorna `null` se não existir. */
export async function getDocument(collection, id) {
  try {
    const doc = await fetchJson(`${BASE}/${collection}/${encodeURIComponent(id)}?key=${API_KEY}`)
    return decodeDoc(doc)
  } catch (err) {
    if (err.status === 404) return null
    throw err
  }
}

/** Lista TODOS os documentos de uma coleção (paginação automática). */
export async function listDocuments(collection, pageSize = 300) {
  const all = []
  let pageToken = ''
  do {
    const url = `${BASE}/${collection}?pageSize=${pageSize}` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '') +
      `&key=${API_KEY}`
    const data = await fetchJson(url)
    for (const d of data.documents || []) all.push(decodeDoc(d))
    pageToken = data.nextPageToken || ''
  } while (pageToken)
  return all
}

// ─── Cache em memória (as funções do Vercel reaproveitam a instância) ───────
// Evita uma consulta ao Firestore a cada requisição de crawler.

const cache = new Map()

export async function cached(key, ttlMs, fn) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.data
  const data = await fn()
  cache.set(key, { at: Date.now(), data })
  return data
}

export const getArticles = (ttlMs = 60_000) =>
  cached('articles', ttlMs, () => listDocuments('articles'))

// Só artigos publicados — rascunhos nunca entram em sitemap, llms.txt, home
// pré-renderizada, páginas de categoria ou HTML para crawlers.
export const getPublishedArticles = async (ttlMs = 60_000) =>
  (await getArticles(ttlMs)).filter(isPublished)

export const getMaps = (ttlMs = 60_000) =>
  cached('maps', ttlMs, async () => {
    try {
      return await listDocuments('maps')
    } catch (err) {
      console.warn('[firestore] mapas indisponíveis:', err.message)
      return []
    }
  })

// Categorias e universos são leituras secundárias (rótulo/badge): se forem
// negadas (ex: coleção `universes` ainda sem regra publicada), seguimos com o
// que o código tem — em vez de derrubar o pré-render da página inteira.
export const getCategories = (ttlMs = 60_000) =>
  cached('categories', ttlMs, async () => {
    try {
      return await listDocuments('categories')
    } catch (err) {
      console.warn('[firestore] categorias indisponíveis:', err.message)
      return []
    }
  })

export const getUniverses = (ttlMs = 60_000) =>
  cached('universes', ttlMs, async () => {
    try {
      return await listDocuments('universes')
    } catch (err) {
      console.warn('[firestore] universos indisponíveis:', err.message)
      return []
    }
  })
