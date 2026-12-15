// ─── IA de edição (cliente) ──────────────────────────────────────────────────
// Chama POST /api/assist com o ID token do admin. Se o token expirar (401),
// tenta uma vez com um token renovado. NUNCA grava no Firestore: devolve as
// sugestões validadas para o preview do editor.

export async function requestAssist(payload, getToken) {
  let token = ''
  try { token = await getToken(false) } catch { token = '' }
  if (!token) {
    const err = new Error('Faça login como administrador para usar a IA de edição.')
    err.status = 401
    throw err
  }

  async function call(idToken) {
    return fetch('/api/assist', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    })
  }

  let res
  try {
    res = await call(token)
    if (res.status === 401) {
      let fresh = ''
      try { fresh = await getToken(true) } catch { fresh = '' }
      if (fresh && fresh !== token) res = await call(fresh)
    }
  } catch {
    const err = new Error('Não foi possível falar com o servidor agora. Verifique sua conexão e tente novamente.')
    err.status = 0
    throw err
  }

  let data = null
  try { data = await res.json() } catch { data = null }
  if (!res.ok) {
    const err = new Error(data?.error || `Não foi possível concluir a solicitação (${res.status}).`)
    err.status = res.status
    err.details = Array.isArray(data?.details) ? data.details : []
    throw err
  }
  if (!data || typeof data !== 'object' || !data.result) {
    const err = new Error('O servidor respondeu num formato inesperado.')
    err.status = 502
    throw err
  }
  return data
}
