// ─── /api/assist — IA de edição para o admin ─────────────────────────────────
// POST { task, article, topics? } + Authorization: Bearer <ID token do Firebase>
// → { task, result: {...validado}, model, provider }
//
// Segurança:
//   - valida o ID token no Firebase Identity Toolkit e exige o e-mail do admin;
//   - a IA NUNCA grava nada: devolve sugestões validadas para o admin revisar
//     no editor e clicar em Aceitar/Descartar (salvar segue sendo manual);
//   - artigos publicados e catálogos vêm do Firestore no servidor; rascunhos
//     de terceiros não entram no contexto (o artigo em edição vem no corpo);
//   - chave do provedor só em variável de ambiente do servidor;
//   - limite de origem, tamanho, rate-limit por admin.

import { getPublishedArticles, getCategories, getUniverses } from '../shared/firestore.mjs'
import { mergeCategories } from '../shared/categories.js'
import { mergeUniverses } from '../shared/universes.js'
import {
  buildAssistMessages, validateAssistantResult,
} from '../shared/assist.js'
import { hasAI, completeChat } from '../server/ai.js'
import { isAllowedOrigin, createRateLimiter, getClientIp } from '../server/askCore.js'
import {
  validateAssistInput, getBearerToken, verifyIdToken, isAdminVerified,
} from '../server/assistCore.js'

export const config = { maxDuration: 60 }

const limiter = createRateLimiter({ windowMs: 10 * 60_000, max: 30 })
// Cache curto da verificação do token (evita um lookup no Firebase por clique).
const TOKEN_CACHE_TTL = 5 * 60_000
const tokenCache = new Map()

function sendJson(res, status, payload, extraHeaders = {}) {
  res.status(status)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v)
  res.end(JSON.stringify(payload))
}

async function verifyWithCache(token) {
  const now = Date.now()
  if (tokenCache.size > 500) {
    for (const [k, v] of tokenCache) if (now - v.at > TOKEN_CACHE_TTL) tokenCache.delete(k)
  }
  const hit = tokenCache.get(token)
  if (hit && now - hit.at <= TOKEN_CACHE_TTL) return hit.verified
  const verified = await verifyIdToken(token)
  if (verified.ok) tokenCache.set(token, { at: now, verified })
  return verified
}

export default async function handler(req, res) {
  if (!isAllowedOrigin(req.headers?.origin)) {
    return sendJson(res, 403, { error: 'Origem não permitida.' })
  }
  if (String(req.method || 'GET').toUpperCase() !== 'POST') {
    return sendJson(res, 405, { error: 'Use POST.' }, { Allow: 'POST' })
  }

  // 1) Login do Firebase + e-mail do admin
  const token = getBearerToken(req.headers || {})
  if (!token) {
    return sendJson(res, 401, { error: 'Faça login como administrador para usar a IA de edição.' })
  }
  const verified = await verifyWithCache(token)
  if (!verified.ok) return sendJson(res, verified.status || 401, { error: verified.error })
  if (!isAdminVerified(verified)) {
    return sendJson(res, 403, { error: 'Apenas o administrador da wiki pode usar a IA de edição.' })
  }

  // 2) Corpo
  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { return sendJson(res, 400, { error: 'JSON inválido.' }) }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendJson(res, 400, { error: 'Corpo inválido.' })
  }
  const validation = validateAssistInput(body)
  if (!validation.ok) {
    return sendJson(res, 400, { error: validation.errors[0], errors: validation.errors })
  }
  const { task, article, topics } = validation.value

  // 3) IA configurada?
  if (!hasAI()) {
    return sendJson(res, 503, {
      error: 'A IA não está configurada neste servidor (falta a variável GROQ_API_KEY).',
    })
  }

  // 4) Rate-limit por admin (e por IP como reserva)
  const limitKey = verified.uid || getClientIp(req.headers || {}, req.socket)
  const allowed = limiter.check(limitKey)
  if (!allowed.allowed) {
    return sendJson(res, 429, {
      error: `Muitas solicitações à IA em pouco tempo. Aguarde cerca de ${Math.max(1, Math.ceil(allowed.retryAfter / 60))} minuto(s).`,
    }, { 'Retry-After': String(allowed.retryAfter) })
  }

  // 5) Contexto real da wiki (servidor): artigos publicados, categorias, universos
  let articles, categories, universes
  try {
    const [arts, cats, uns] = await Promise.all([
      getPublishedArticles(), getCategories(), getUniverses(),
    ])
    articles = arts
    categories = mergeCategories(cats)
    universes = mergeUniverses(uns)
  } catch (err) {
    console.error('[api/assist] firestore:', err.message)
    return sendJson(res, 502, { error: 'Não consegui consultar os artigos da wiki agora. Tente novamente em instantes.' })
  }

  const ctx = { article, articles, categories, universes, topics }

  // 6) Prompt + chamada do modelo (JSON), com uma nova tentativa se o JSON vier quebrado
  let messages
  try {
    messages = buildAssistMessages(task, { article, topics }, { articles, categories, universes })
  } catch (err) {
    return sendJson(res, 400, { error: err?.message || 'Não consegui montar o pedido.' })
  }

  const maxTokens = task === 'review' || task === 'draft' ? 2600 : 1600
  let lastRaw = ''
  let lastErrors = []
  let providerInfo = null

  for (let attempt = 0; attempt < 2; attempt++) {
    let completion
    try {
      completion = await completeChat(messages, {
        json: true,
        temperature: 0.2,
        maxTokens,
        reasoningEffort: 'low',
        timeoutMs: 55_000,
      })
    } catch (err) {
      console.error('[api/assist] provider:', err.message)
      return sendJson(res, 502, {
        error: 'A IA não respondeu agora. Tente novamente em alguns instantes.',
      })
    }
    providerInfo = { provider: completion.provider, model: completion.model }
    lastRaw = completion.text
    try {
      lastErrors = []
      const check = validateAssistantResult(task, lastRaw, ctx)
      if (check.ok) {
        return sendJson(res, 200, {
          task,
          result: check.value,
          warnings: check.warnings || [],
          ...providerInfo,
        })
      }
      lastErrors = check.errors || []
    } catch (err) {
      lastErrors = [err?.message || 'Resposta inválida.']
    }
    if (attempt === 0) {
      // Pede correção do formato na segunda tentativa, sem expor detalhes internos.
      messages = [
        ...messages,
        { role: 'assistant', content: String(lastRaw).slice(0, 4000) },
        {
          role: 'user',
          content: `Sua resposta anterior não passou na validação (${lastErrors.join('; ') || 'formato inválido'}). Responda NOVAMENTE apenas com o objeto JSON válido, completo, seguindo exatamente o formato e usando somente códigos/ids existentes.`,
        },
      ]
    }
  }

  console.error('[api/assist] validação falhou:', lastErrors.join('; '))
  return sendJson(res, 422, {
    error: 'A IA respondeu num formato inválido. Tente novamente.',
    details: lastErrors.slice(0, 3),
    ...(providerInfo || {}),
  })
}
