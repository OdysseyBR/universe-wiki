// ─── Firestore via REST (app mobile) ─────────────────────────────────────────
// O app é somente leitura para artigos/categorias/universos/mapas (coleções
// públicas) e pode CRIAR relatos (leitura/moderação é só do admin no site).
// Usar a API REST em vez do SDK do Firebase deixa o app mais leve e dispensa
// configuração nativa (google-services.json etc.) para ler a wiki.
//
// A API key abaixo é a chave PÚBLICA do projeto (a mesma do site); a proteção
// real vem das regras do Firestore (firestore.rules).

import { FIREBASE } from './config.js'

const BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE.projectId)}/databases/(default)/documents`

// ─── Codificação/decodificação de valores do Firestore ───────────────────────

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
  for (const [k, v] of Object.entries(fields || {})) out[k] = decodeValue(v)
  return out
}

export function decodeDoc(doc) {
  if (!doc || !doc.name) return null
  const id = doc.name.split('/').pop()
  return { id, ...decodeFields(doc.fields || {}) }
}

function encodeValue(value) {
  if (value == null) return { nullValue: null }
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  }
  if (value instanceof Date) return { timestampValue: value.toISOString() }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } }
  if (typeof value === 'object') {
    return { mapValue: { fields: encodeFields(value) } }
  }
  return { stringValue: String(value) }
}

function encodeFields(obj) {
  const fields = {}
  for (const [k, v] of Object.entries(obj || {})) fields[k] = encodeValue(v)
  return fields
}

// ─── HTTP ────────────────────────────────────────────────────────────────────

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { accept: 'application/json', ...(options.headers || {}) },
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    const err = new Error(`Firestore ${res.status}: ${body.slice(0, 300)}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

function withKey(url) {
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}key=${encodeURIComponent(FIREBASE.apiKey)}`
}

// Lê um documento. Devolve null se não existir.
export async function restGetDocument(collection, id) {
  const url = withKey(`${BASE}/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`)
  try {
    return decodeDoc(await fetchJson(url))
  } catch (err) {
    if (err.status === 404) return null
    throw err
  }
}

// Lista TODOS os documentos de uma coleção (paginação automática).
export async function restListDocuments(collection, pageSize = 300) {
  const all = []
  let pageToken = ''
  do {
    const url = withKey(
      `${BASE}/${encodeURIComponent(collection)}?pageSize=${pageSize}` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '')
    )
    const data = await fetchJson(url)
    for (const d of data.documents || []) {
      const doc = decodeDoc(d)
      if (doc) all.push(doc)
    }
    pageToken = data.nextPageToken || ''
  } while (pageToken)
  return all
}

// ─── Criação de relato (única escrita pública) ───────────────────────────────
// As regras exigem status == 'open' e createdAt == request.time. O horário do
// servidor entra como transformação (REQUEST_TIME), igual ao serverTimestamp()
// do SDK — o cliente não consegue forjar a data.

function generateId() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < 20; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

export async function restCreateReport(fields) {
  const id = generateId()
  const name = `projects/${FIREBASE.projectId}/databases/(default)/documents/reports/${id}`
  const write = {
    update: { name, fields: encodeFields(fields) },
    currentDocument: { exists: false },
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
  }
  const data = await fetchJson(withKey(`${BASE}:commit`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [write] }),
  })
  return { id, commitTime: data.commitTime || null }
}
