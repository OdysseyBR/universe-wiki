// ─── Cliente do assistente de IA (app mobile) ────────────────────────────────
// O app não tem chave de IA: ele chama POST {WIKI_URL}/api/ask, a mesma função
// do site (Groq com reserva Cerebras, rate-limit, cache, fontes em X-Sources).
// Usa `expo/fetch` para conseguir ler a resposta em streaming no celular; se o
// streaming não estiver disponível, cai para res.text() sem quebrar.

import { fetch as expoFetch } from 'expo/fetch'
import { WIKI_URL } from './config.js'

export function parseSourcesHeader(headerValue) {
  if (!headerValue) return []
  try {
    const raw = String(headerValue)
    let text = raw
    try { text = decodeURIComponent(raw) } catch { text = raw }
    const list = JSON.parse(text)
    if (!Array.isArray(list)) return []
    return list.filter(s => s && typeof s.id === 'string' && s.id && typeof s.title === 'string')
  } catch {
    return []
  }
}

// Pergunta à Vaha. `onDelta(textoAcumulado)` é chamado a cada pedaço recebido.
// Devolve { text, sources }. Erros HTTP viram Error com mensagem em português.
export async function askVaha({ question, articleCode, history = [], signal, onDelta }) {
  const res = await expoFetch(`${WIKI_URL}/api/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/plain' },
    body: JSON.stringify({
      question,
      ...(articleCode ? { articleCode } : {}),
      history,
    }),
    signal,
  })

  const sources = parseSourcesHeader(res.headers?.get?.('x-sources'))

  if (!res.ok) {
    let message = 'Não foi possível responder agora. Tente novamente.'
    try {
      const data = await res.json()
      if (data?.error) message = data.error
    } catch { /* resposta não-JSON */ }
    const err = new Error(message)
    err.status = res.status
    throw err
  }

  let acc = ''
  const emit = (chunk) => {
    if (!chunk) return
    acc += chunk
    onDelta?.(acc)
  }

  const canStream = res.body && typeof res.body.getReader === 'function' && typeof TextDecoder !== 'undefined'
  if (canStream) {
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      emit(decoder.decode(value, { stream: true }))
    }
    emit(decoder.decode())
  } else {
    emit(await res.text())
  }

  return { text: acc, sources }
}
