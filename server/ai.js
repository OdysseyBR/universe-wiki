// ─── Provedores de IA (servidor) ─────────────────────────────────────────────
// Isolado num arquivo só: Groq (principal) e Cerebras (reserva automática).
// Ambos usam a API compatível com OpenAI (/chat/completions, streaming SSE).
// As chaves ficam SÓ em variáveis de ambiente do servidor — nunca no bundle.
//
// Variáveis:
//   GROQ_API_KEY        (obrigatória para o assistente)
//   GROQ_MODEL          (padrão: openai/gpt-oss-120b)
//   CEREBRAS_API_KEY    (opcional — reserva se o Groq estourar limite/erro)
//   CEREBRAS_MODEL      (padrão: gpt-oss-120b)

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const CEREBRAS_URL = 'https://api.cerebras.ai/v1/chat/completions'

export function getProviders() {
  const list = []
  if (process.env.GROQ_API_KEY) {
    list.push({
      name: 'groq',
      url: GROQ_URL,
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    })
  }
  if (process.env.CEREBRAS_API_KEY) {
    list.push({
      name: 'cerebras',
      url: CEREBRAS_URL,
      apiKey: process.env.CEREBRAS_API_KEY,
      model: process.env.CEREBRAS_MODEL || 'gpt-oss-120b',
    })
  }
  return list
}

export function hasAI() {
  return getProviders().length > 0
}

export function aiInfo() {
  return getProviders().map(p => ({ name: p.name, model: p.model }))
}

// ─── Leitura do stream SSE (compatível com OpenAI) ───────────────────────────

function deltaFromLine(line) {
  if (!line.startsWith('data:')) return null
  const data = line.slice(5).trim()
  if (!data || data === '[DONE]') return null
  try {
    const json = JSON.parse(data)
    const delta = json.choices?.[0]?.delta?.content
    return typeof delta === 'string' && delta.length ? delta : null
  } catch {
    return null
  }
}

// Transforma o stream SSE do provedor em pedaços de texto da resposta.
// (Ignora o campo `reasoning` dos modelos com raciocínio.)
export async function* parseSSE(readable) {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of readable) {
    buffer += decoder.decode(chunk, { stream: true })
    let idx
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).replace(/\r$/, '')
      buffer = buffer.slice(idx + 1)
      const delta = deltaFromLine(line)
      if (delta) yield delta
    }
  }
  buffer += decoder.decode()
  if (buffer.trim()) {
    const delta = deltaFromLine(buffer.trim())
    if (delta) yield delta
  }
}

// ─── Requisição a um provedor ────────────────────────────────────────────────

function buildRequest(provider, messages, opts, withReasoning = true) {
  const body = {
    model: provider.model,
    messages,
    temperature: opts.temperature ?? 0.4,
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
    ...(opts.stream ? { stream: true } : {}),
    ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    ...(withReasoning && opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
  }
  return {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
      Accept: opts.stream ? 'text/event-stream' : 'application/json',
    },
    body: JSON.stringify(body),
    ...(opts.signal ? { signal: opts.signal } : {}),
  }
}

function shouldRetryWithoutReasoning(status, bodyText) {
  return status === 400 && /reasoning/i.test(bodyText)
}

// Erro padronizado quando nem o provedor principal nem a reserva responderam.
function providerError(lastErr, tried) {
  const err = new Error(
    lastErr?.message
      ? `Nenhum provedor de IA respondeu (${tried.join(', ')}): ${lastErr.message}`
      : 'Nenhum provedor de IA respondeu.'
  )
  err.status = lastErr?.status || 502
  err.tried = tried
  return err
}

// ─── Streaming (assistente do leitor) ────────────────────────────────────────

// Gera os pedaços da resposta. Tenta o primeiro provedor; se ele falhar ANTES
// de mandar texto (429, 5xx, chave inválida…), passa para a reserva sozinho.
export async function* streamChat(messages, opts = {}) {
  const providers = getProviders()
  if (!providers.length) {
    const err = new Error('IA não configurada.')
    err.code = 'not_configured'
    throw err
  }

  let lastErr = null
  const tried = []

  for (const provider of providers) {
    tried.push(provider.name)
    let res
    try {
      res = await fetch(provider.url, buildRequest(provider, messages, { ...opts, stream: true }, true))
      if (res.status === 400) {
        const bodyText = await res.text().catch(() => '')
        if (shouldRetryWithoutReasoning(res.status, bodyText)) {
          res = await fetch(provider.url, buildRequest(provider, messages, { ...opts, stream: true }, false))
        } else {
          lastErr = new Error(`${provider.name} 400: ${bodyText.slice(0, 200)}`)
          lastErr.status = 400
          continue
        }
      }
    } catch (err) {
      lastErr = err
      continue
    }

    if (!res.ok || !res.body) {
      const bodyText = await res.text().catch(() => '')
      lastErr = new Error(`${provider.name} ${res.status}: ${bodyText.slice(0, 200)}`)
      lastErr.status = res.status
      continue
    }

    let yielded = false
    try {
      for await (const delta of parseSSE(res.body)) {
        yielded = true
        yield delta
      }
      return
    } catch (err) {
      if (yielded) throw err // já começou a responder: não dá para trocar no meio
      lastErr = err
    }
  }

  throw providerError(lastErr, tried)
}

// ─── Resposta completa (assistente de edição do admin) ───────────────────────

export async function completeChat(messages, opts = {}) {
  const providers = getProviders()
  if (!providers.length) {
    const err = new Error('IA não configurada.')
    err.code = 'not_configured'
    throw err
  }

  let lastErr = null
  const tried = []
  const timeoutMs = opts.timeoutMs ?? 45_000

  for (const provider of providers) {
    tried.push(provider.name)
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
      ? AbortSignal.timeout(timeoutMs)
      : opts.signal
    try {
      let res = await fetch(provider.url, buildRequest(provider, messages, { ...opts, stream: false }, true))
      if (res.status === 400) {
        const bodyText = await res.text().catch(() => '')
        if (shouldRetryWithoutReasoning(res.status, bodyText)) {
          res = await fetch(provider.url, buildRequest(provider, messages, { ...opts, stream: false }, false))
        } else {
          lastErr = new Error(`${provider.name} 400: ${bodyText.slice(0, 200)}`)
          lastErr.status = 400
          continue
        }
      }
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '')
        lastErr = new Error(`${provider.name} ${res.status}: ${bodyText.slice(0, 200)}`)
        lastErr.status = res.status
        continue
      }
      const data = await res.json()
      const choice = data.choices?.[0]
      const text = choice?.message?.content
      if (typeof text !== 'string' || !text.trim()) {
        lastErr = new Error(`${provider.name}: resposta vazia (${choice?.finish_reason || 'sem motivo'})`)
        continue
      }
      return { text, provider: provider.name, model: data.model || provider.model }
    } catch (err) {
      lastErr = err
    }
  }

  throw providerError(lastErr, tried)
}
