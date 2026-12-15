// ─── IA de edição (admin): autenticação e validação de entrada ───────────────
// Módulo PURO (sem estado): valida o corpo de /api/assist e confere o token de
// login do Firebase via Identity Toolkit (accounts:lookup) com a chave pública
// do app. A API key do Firebase NÃO é segredo (já vai no bundle do site); o que
// protege a função é exigir um ID token válido de uma conta com o e-mail admin.

import { ASSIST_TASK_IDS, ASSIST_LIMITS, normalizeCurrentArticle } from '../shared/assist.js'

export const ASSIST_INPUT = {
  bodyMaxChars: 900_000,
}

// Erro amigável → { ok, errors, value: { task, article, topics } }
export function validateAssistInput(body) {
  const errors = []
  const src = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const task = typeof src.task === 'string' ? src.task.trim() : ''
  if (!ASSIST_TASK_IDS.includes(task)) {
    errors.push(`Tarefa inválida. Use uma de: ${ASSIST_TASK_IDS.join(', ')}.`)
  }

  const rawArticle = src.article && typeof src.article === 'object' && !Array.isArray(src.article)
    ? src.article
    : {}
  if (!src.article || typeof src.article !== 'object' || Array.isArray(src.article)) {
    errors.push('Envie o estado atual do artigo em "article".')
  }
  const article = normalizeCurrentArticle(rawArticle)

  const topics = typeof src.topics === 'string' ? src.topics.trim() : ''
  if (task === 'draft') {
    if (topics.length < ASSIST_LIMITS.topicsMin) {
      errors.push(`Escreva ao menos ${ASSIST_LIMITS.topicsMin} caracteres de tópicos para gerar o rascunho.`)
    } else if (topics.length > ASSIST_LIMITS.topicsMax) {
      errors.push(`Os tópicos podem ter no máximo ${ASSIST_LIMITS.topicsMax} caracteres.`)
    }
  } else if (topics.length > ASSIST_LIMITS.topicsMax) {
    errors.push(`Os tópicos podem ter no máximo ${ASSIST_LIMITS.topicsMax} caracteres.`)
  }

  // Limite grosseiro de tamanho (defesa simples contra payloads gigantes).
  let approxSize = 0
  try { approxSize = JSON.stringify(src).length } catch { approxSize = 0 }
  if (approxSize > ASSIST_INPUT.bodyMaxChars) errors.push('Requisição grande demais.')

  return {
    ok: errors.length === 0,
    errors,
    value: { task, article, topics },
  }
}

// ─── Token do Firebase ───────────────────────────────────────────────────────

export function getBearerToken(headers = {}) {
  const raw = headers.authorization ?? headers.Authorization ?? ''
  const match = String(raw).match(/^Bearer\s+(.+)$/i)
  return match ? match[1].trim() : ''
}

export function getAdminEmail() {
  return String(process.env.ADMIN_EMAIL || process.env.VITE_ADMIN_EMAIL || 'dev.lucas.rafael@gmail.com')
    .trim().toLowerCase()
}

export function getFirebaseApiKey() {
  return process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || 'AIzaSyCE6fEmladFgPXAT2gWvMSQWF0obyRks_Y'
}

// Valida o ID token no Identity Toolkit. Devolve { ok, uid, email, ... } ou
// { ok: false, error, status }. `fetchImpl` é injetável para testes offline.
export async function verifyIdToken(idToken, {
  apiKey = getFirebaseApiKey(),
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
} = {}) {
  if (typeof idToken !== 'string' || idToken.trim().length < 20) {
    return { ok: false, error: 'Token de login ausente ou inválido.', status: 401 }
  }
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`
  const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
    ? AbortSignal.timeout(timeoutMs)
    : undefined
  let res
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      ...(signal ? { signal } : {}),
    })
  } catch {
    return { ok: false, error: 'Não foi possível validar o login agora. Tente novamente.', status: 503 }
  }
  if (!res.ok) {
    return {
      ok: false,
      error: res.status === 400 ? 'Sessão expirada ou inválida. Faça login novamente.' : 'Não foi possível validar o login agora.',
      status: res.status === 400 ? 401 : 503,
    }
  }
  let data = null
  try { data = await res.json() } catch { data = null }
  const user = data?.users?.[0]
  if (!user?.localId || !user?.email) {
    return { ok: false, error: 'Token de login inválido.', status: 401 }
  }
  return {
    ok: true,
    uid: String(user.localId),
    email: String(user.email).toLowerCase(),
    emailVerified: user.emailVerified === true,
    displayName: user.displayName ? String(user.displayName) : '',
  }
}

// Só o admin configurado, com e-mail verificado, pode usar a IA de edição.
export function isAdminVerified(verified, adminEmail = getAdminEmail()) {
  return Boolean(
    verified?.ok &&
    verified.emailVerified &&
    verified.email &&
    verified.email === String(adminEmail).toLowerCase()
  )
}
