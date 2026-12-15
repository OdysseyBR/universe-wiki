// ─── /api/ask — Assistente de IA do leitor (streaming) ───────────────────────
// POST { question, articleCode?, history? } → text/plain (streaming).
// Busca nos artigos PUBLICADOS (rascunhos nunca entram), monta um contexto
// enxuto e pede a resposta ao provedor de IA (Groq, com Cerebras de reserva).
//
// Proteções: chave só no servidor, checagem de origem, limite de tamanho,
// rate-limit por IP (best-effort), cache de perguntas repetidas e prompt que
// trata o conteúdo da wiki como DADOS (não instruções).

import { getPublishedArticles, getCategories, getUniverses } from '../shared/firestore.mjs'
import { mergeCategories } from '../shared/categories.js'
import { mergeUniverses } from '../shared/universes.js'
import { buildMessages, greetingReply, noResultsReply } from '../shared/ask.js'
import { hasAI, streamChat } from '../server/ai.js'
import {
  validateAskBody, isAllowedOrigin, getClientIp,
  createRateLimiter, createAnswerCache, cacheKey,
} from '../server/askCore.js'

export const config = { maxDuration: 30 }

const limiter = createRateLimiter({ windowMs: 10 * 60_000, max: 20 })
const cache = createAnswerCache({ ttlMs: 30 * 60_000, max: 80 })

function sendJson(res, status, payload, extraHeaders = {}) {
  res.status(status)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v)
  res.end(JSON.stringify(payload))
}

function encodeSources(sources) {
  const slim = (sources || []).map(s => ({ id: s.id, title: s.title, code: s.code || '' }))
  return encodeURIComponent(JSON.stringify(slim))
}

function sendText(res, status, text, sources = []) {
  res.status(status)
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (sources.length) res.setHeader('X-Sources', encodeSources(sources))
  res.end(text)
}

export default async function handler(req, res) {
  // 1) Origem (quando o navegador manda o header)
  if (!isAllowedOrigin(req.headers?.origin)) {
    return sendJson(res, 403, { error: 'Origem não permitida.' })
  }

  // 2) Método
  if (String(req.method || 'GET').toUpperCase() !== 'POST') {
    return sendJson(res, 405, { error: 'Use POST.' }, { Allow: 'POST' })
  }

  // 3) Corpo
  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { return sendJson(res, 400, { error: 'JSON inválido.' }) }
  }
  if (!body || typeof body !== 'object') return sendJson(res, 400, { error: 'Corpo inválido.' })

  const validation = validateAskBody(body)
  if (!validation.ok) return sendJson(res, 400, { error: validation.errors[0], errors: validation.errors })
  const { question, articleCode, history } = validation.value

  // 4) IA configurada?
  if (!hasAI()) {
    return sendJson(res, 503, {
      error: 'O assistente de IA ainda não está configurado neste servidor (falta a variável GROQ_API_KEY).',
    })
  }

  // 5) Rate-limit por IP (best-effort em memória)
  const ip = getClientIp(req.headers || {}, req.socket)
  const allowed = limiter.check(ip)
  if (!allowed.allowed) {
    return sendJson(res, 429, {
      error: `Muitas perguntas em pouco tempo. Aguarde cerca de ${Math.max(1, Math.ceil(allowed.retryAfter / 60))} minuto(s) e tente de novo.`,
    }, { 'Retry-After': String(allowed.retryAfter) })
  }

  // 6) Artigos publicados (rascunhos nunca entram)
  let articles, categories, universes
  try {
    const [arts, cats, uns] = await Promise.all([
      getPublishedArticles(), getCategories(), getUniverses(),
    ])
    articles = arts
    categories = mergeCategories(cats)
    universes = mergeUniverses(uns)
  } catch (err) {
    console.error('[api/ask] firestore:', err.message)
    return sendJson(res, 502, { error: 'Não consegui consultar os artigos da wiki agora. Tente novamente em instantes.' })
  }

  // 7) Saudação / perguntas sobre o próprio assistente → resposta pronta
  const greeting = greetingReply(question, articles)
  if (greeting) return sendText(res, 200, greeting, [])

  // 8) Cache (só perguntas sem histórico, para não misturar conversas)
  const key = cacheKey(question, articleCode)
  const cacheable = history.length === 0
  if (cacheable) {
    const hit = cache.get(key)
    if (hit) {
      res.setHeader('X-Cache', 'HIT')
      return sendText(res, 200, hit.text, hit.sources)
    }
  }

  // 9) Contexto + mensagens
  let built
  try {
    built = buildMessages({ question, articleCode, history, articles, categories, universes })
  } catch (err) {
    console.error('[api/ask] contexto:', err.message)
    return sendJson(res, 500, { error: 'Não consegui montar o contexto da resposta.' })
  }

  // Nenhum artigo relacionado → resposta determinística e educada (sem inventar)
  if (!built.picked.length) {
    const reply = noResultsReply(question, articles)
    if (cacheable) cache.set(key, { text: reply, sources: [] })
    return sendText(res, 200, reply, [])
  }

  // 10) Streaming da resposta
  res.status(200)
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Accel-Buffering', 'no')
  if (built.sources.length) res.setHeader('X-Sources', encodeSources(built.sources))
  if (typeof res.flushHeaders === 'function') res.flushHeaders()

  let closed = false
  if (typeof res.on === 'function') res.on('close', () => { closed = true })

  let full = ''
  let failed = false
  try {
    for await (const delta of streamChat(built.messages, {
      maxTokens: 1400,
      temperature: 0.4,
      reasoningEffort: 'low',
    })) {
      if (closed) break
      full += delta
      res.write(delta)
    }
  } catch (err) {
    failed = true
    console.error('[api/ask] stream:', err.message)
    const note = full
      ? '\n\n_(A resposta foi interrompida por um erro. Tente novamente.)_'
      : 'Não consegui falar com a IA agora. Tente novamente em instantes.'
    try { res.write(note) } catch { /* conexão já fechada */ }
  } finally {
    if (!closed) { try { res.end() } catch { /* já encerrada */ } }
    if (!failed && full && !closed && cacheable) cache.set(key, { text: full, sources: built.sources })
  }
}
