// ─── Regras de requisição do assistente (PURO, testável) ─────────────────────
// Validação do corpo, checagem de origem, rate-limit por IP e cache de
// respostas. Fica fora de api/ask.js para os testes importarem sem rede.

import { normalizeText } from '../shared/search.js'

export const ASK_LIMITS = {
  questionMin: 2,
  questionMax: 600,
  articleCodeMax: 80,
  historyItems: 4,
  historyItemChars: 2000,
  historyTotalChars: 4000,
}

// Valida o corpo da requisição POST /api/ask.
// Devolve { ok, errors, value: { question, articleCode, history } }.
export function validateAskBody(body) {
  const errors = []
  const source = body && typeof body === 'object' ? body : {}

  const question = typeof source.question === 'string'
    ? source.question.replace(/\s+/g, ' ').trim()
    : ''
  if (question.length < ASK_LIMITS.questionMin) errors.push('Escreva uma pergunta.')
  else if (question.length > ASK_LIMITS.questionMax) errors.push(`A pergunta pode ter no máximo ${ASK_LIMITS.questionMax} caracteres.`)

  let articleCode = typeof source.articleCode === 'string' ? source.articleCode.trim() : ''
  if (articleCode.length > ASK_LIMITS.articleCodeMax) articleCode = ''
  // código/ID só tem letras, números e hífen — evita lixo vindo de terceiros
  if (articleCode && !/^[\p{L}\p{N}-]+$/u.test(articleCode)) articleCode = ''

  const rawHistory = Array.isArray(source.history) ? source.history : []
  const valid = []
  for (const item of rawHistory) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue
    if (typeof item.content !== 'string') continue
    const content = item.content.replace(/\r\n/g, '\n').trim().slice(0, ASK_LIMITS.historyItemChars)
    if (!content) continue
    valid.push({ role: item.role, content })
  }
  // mantém apenas as últimas mensagens, dentro do limite total de caracteres
  let history = []
  let total = 0
  for (let i = valid.length - 1; i >= 0; i--) {
    const item = valid[i]
    if (history.length >= ASK_LIMITS.historyItems) break
    if (total + item.content.length > ASK_LIMITS.historyTotalChars) break
    history.unshift(item)
    total += item.content.length
  }
  // a conversa precisa começar com uma pergunta do leitor (histórico coerente)
  while (history.length && history[0].role !== 'user') history.shift()

  return {
    ok: errors.length === 0,
    errors,
    value: { question, articleCode, history },
  }
}

// ─── Origem ──────────────────────────────────────────────────────────────────

const ALLOWED_HOSTS = new Set(['www.vahawiki.xyz', 'vahawiki.xyz', 'localhost', '127.0.0.1', '[::1]', '::1'])

export function isAllowedOrigin(origin) {
  if (!origin) return true // navegação direta/curl: sem Origin
  let url
  try { url = new URL(origin) } catch { return false }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  if (ALLOWED_HOSTS.has(host)) return true
  if (host.endsWith('.vercel.app')) return true // previews/deploy da Vercel
  const extra = String(process.env.ASK_EXTRA_ORIGINS || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  return extra.includes(host)
}

export function getClientIp(headers = {}, socket = null) {
  const fwd = headers['x-forwarded-for'] || headers['X-Forwarded-For']
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim()
  return headers['x-real-ip'] || socket?.remoteAddress || 'unknown'
}

// ─── Rate-limit por IP (best-effort, em memória) ─────────────────────────────

export function createRateLimiter({ windowMs = 10 * 60_000, max = 20 } = {}) {
  const hits = new Map()

  function cleanup(now) {
    for (const [key, arr] of hits) {
      const alive = arr.filter(t => now - t < windowMs)
      if (alive.length) hits.set(key, alive)
      else hits.delete(key)
    }
  }

  return {
    check(key, now = Date.now()) {
      if (hits.size > 2000) cleanup(now)
      const arr = (hits.get(key) || []).filter(t => now - t < windowMs)
      if (arr.length >= max) {
        const retryAfter = Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000))
        hits.set(key, arr)
        return { allowed: false, retryAfter, remaining: 0 }
      }
      arr.push(now)
      hits.set(key, arr)
      return { allowed: true, remaining: max - arr.length, retryAfter: 0 }
    },
    reset() { hits.clear() },
    size() { return hits.size },
  }
}

// ─── Cache de respostas prontas (perguntas repetidas) ────────────────────────

export function cacheKey(question, articleCode = '') {
  return `${normalizeText(question)}|${String(articleCode || '').toLowerCase()}`
}

export function createAnswerCache({ ttlMs = 30 * 60_000, max = 80 } = {}) {
  const entries = new Map()

  return {
    get(key, now = Date.now()) {
      const entry = entries.get(key)
      if (!entry) return null
      if (now - entry.at > ttlMs) { entries.delete(key); return null }
      return entry.value
    },
    set(key, value, now = Date.now()) {
      if (entries.has(key)) entries.delete(key)
      entries.set(key, { at: now, value })
      while (entries.size > max) entries.delete(entries.keys().next().value)
    },
    clear() { entries.clear() },
    size() { return entries.size },
  }
}
