import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Sparkles, Send, Square, Trash2, Copy, Check, Loader,
  BookOpen, AlertTriangle, X, RotateCcw,
} from 'lucide-react'
import { getAllArticles } from '../lib/db'
import { isPublished } from '../../shared/articles'
import { buildSuggestions } from '../../shared/ask'
import { renderAssistantMarkdown } from '../../shared/aimarkdown'
import Seo from '../components/Seo'

const STORAGE_KEY = 'vaha_ask_chat_v1'
const MAX_STORED = 30

function loadStoredMessages() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-MAX_STORED)
  } catch { return [] }
}

export default function AskPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [messages, setMessages] = useState(loadStoredMessages)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [articleCode, setArticleCode] = useState(() => searchParams.get('article') || '')
  const [allArticles, setAllArticles] = useState([])
  const [copiedIndex, setCopiedIndex] = useState(-1)

  const abortRef = useRef(null)
  const autoSentRef = useRef(false)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  const published = useMemo(() => allArticles.filter(isPublished), [allArticles])
  const suggestions = useMemo(() => buildSuggestions(published, 4), [published])

  const contextArticle = useMemo(() => {
    if (!articleCode) return null
    const key = articleCode.toLowerCase()
    return allArticles.find(a => (a.code || '').toLowerCase() === key || a.id === articleCode) || null
  }, [allArticles, articleCode])

  useEffect(() => {
    let alive = true
    getAllArticles()
      .then(list => { if (alive) setAllArticles(list) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  // Persiste a conversa no navegador (últimas 30 mensagens).
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED))) } catch { /* sem storage */ }
  }, [messages])

  // Rola para o fim quando entra mensagem nova ou a resposta termina.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, sending])

  // ?q=... → pergunta uma vez e some da URL (não repete ao recarregar).
  useEffect(() => {
    const params = new URLSearchParams(searchParams)
    if (!params.has('q')) return
    const question = params.get('q') || ''
    params.delete('q')
    const search = params.toString()
    navigate({ pathname: '/ask', search: search ? `?${search}` : '' }, { replace: true })
    if (autoSentRef.current) return
    autoSentRef.current = true
    if (question.trim()) sendQuestion(question)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function sendQuestion(raw, { retry = false } = {}) {
    const question = String(raw ?? '').replace(/\s+/g, ' ').trim()
    if (!question || sending) return
    if (question.length < 2) { setError('Escreva uma pergunta.'); return }
    if (question.length > 600) { setError('A pergunta pode ter no máximo 600 caracteres.'); return }

    setError('')
    setInput('')

    // Histórico: últimas 4 mensagens com conteúdo (sem a pergunta atual).
    let history = messages
      .filter(m => m.content && (m.role === 'user' || m.role === 'assistant'))
      .slice(-4)
      .map(({ role, content }) => ({ role, content: content.slice(0, 2000) }))
    if (retry && history.length && history[history.length - 1].role === 'user') {
      history = history.slice(0, -1)
    }

    setMessages(prev => [...prev, { role: 'user', content: question }, { role: 'assistant', content: '' }])
    setSending(true)
    const controller = new AbortController()
    abortRef.current = controller
    let acc = ''
    let sources = []

    function updateAssistant(content) {
      setMessages(prev => {
        const copy = [...prev]
        if (!copy.length) return prev
        copy[copy.length - 1] = { role: 'assistant', content, sources }
        return copy
      })
    }

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          ...(articleCode ? { articleCode } : {}),
          history,
        }),
        signal: controller.signal,
      })

      const rawSources = res.headers.get('x-sources')
      if (rawSources) {
        try { sources = JSON.parse(decodeURIComponent(rawSources)) } catch { sources = [] }
      }

      if (!res.ok) {
        let msg = 'Não foi possível responder agora. Tente novamente.'
        try {
          const data = await res.json()
          if (data?.error) msg = data.error
        } catch { /* resposta não-JSON */ }
        throw new Error(msg)
      }

      if (!res.body) {
        acc = await res.text()
        updateAssistant(acc)
      } else {
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          acc += decoder.decode(value, { stream: true })
          updateAssistant(acc)
        }
        acc += decoder.decode()
        updateAssistant(acc)
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (acc) updateAssistant(`${acc}\n\n_(Resposta interrompida.)_`)
        else setMessages(prev => prev.slice(0, -1))
      } else {
        console.error('[ask]', err)
        setMessages(prev => prev.slice(0, -1))
        setError(err?.message || 'Não foi possível responder agora. Tente novamente.')
      }
    } finally {
      setSending(false)
      abortRef.current = null
      inputRef.current?.focus()
    }
  }

  function stop() {
    abortRef.current?.abort()
  }

  function retry() {
    if (sending) return
    const last = [...messages].reverse().find(m => m.role === 'user')
    if (!last) return
    setError('')
    setMessages(prev => {
      const copy = [...prev]
      if (copy.length && copy[copy.length - 1].role === 'user') copy.pop()
      return copy
    })
    sendQuestion(last.content, { retry: true })
  }

  function clearChat() {
    abortRef.current?.abort()
    setMessages([])
    setError('')
    setCopiedIndex(-1)
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* sem storage */ }
  }

  function removeContext() {
    setArticleCode('')
    navigate('/ask', { replace: true })
  }

  async function copyMessage(message, index) {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedIndex(index)
      setTimeout(() => setCopiedIndex(i => (i === index ? -1 : i)), 1500)
    } catch { /* clipboard indisponível */ }
  }

  function handleContentClick(e) {
    const link = e.target.closest?.('a')
    if (!link) return
    const href = link.getAttribute('href') || ''
    if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault()
      navigate(href)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendQuestion(input)
    }
  }

  const lastErrorRetryable = Boolean(error) && messages.length > 0 && messages[messages.length - 1].role === 'user'

  return (
    <div className="flex h-full min-h-0 animate-fade-in flex-col">
      <Seo
        title="Perguntar à IA"
        description="Assistente da Vaha Wiki: pergunte sobre reinos, personagens, eventos e receba respostas baseadas nos artigos publicados, com fontes."
        path="/ask"
      />

      {/* Cabeçalho compacto da conversa */}
      <header className="flex flex-shrink-0 items-center gap-3 border-b border-wiki-border bg-wiki-surface px-4 py-2.5 pr-16 sm:pl-5">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 font-sans text-base font-bold text-wiki-charcoal sm:text-lg">
            <Sparkles size={18} className="flex-shrink-0 text-wiki-teal" /> Perguntar à Vaha
          </h1>
          <p className="mt-0.5 truncate text-[11px] text-wiki-text-muted sm:text-xs">
            Respostas baseadas nos artigos publicados, com as fontes citadas.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={clearChat}
            className="btn-wiki flex-shrink-0 text-xs"
            title="Limpar conversa"
            aria-label="Limpar conversa"
          >
            <Trash2 size={12} /> <span className="hidden sm:inline">Limpar conversa</span>
          </button>
        )}
      </header>

      {/* Artigo em foco */}
      {articleCode && (
        <div className="flex-shrink-0 border-b border-wiki-border bg-wiki-teal/[0.04] px-4 py-2 sm:px-5">
          <div className="mx-auto flex max-w-3xl">
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-wiki-teal/40 bg-wiki-teal/10 py-1 pl-2.5 pr-1.5 text-xs text-wiki-teal">
              <BookOpen size={12} className="flex-shrink-0" />
              <span className="truncate">
                Perguntando no contexto de: <strong className="text-wiki-charcoal">{contextArticle?.title || articleCode}</strong>
              </span>
              <button
                type="button"
                onClick={removeContext}
                className="ml-1 flex-shrink-0 rounded p-0.5 hover:text-wiki-red"
                title="Remover contexto do artigo"
                aria-label="Remover contexto"
              >
                <X size={12} />
              </button>
            </span>
          </div>
        </div>
      )}

      {/* Conversa (rola por dentro; o campo de pergunta fica fixo embaixo) */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-5 sm:px-6">
          {messages.length === 0 ? (
            <div className="mx-auto my-auto max-w-xl py-4 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-wiki-teal/30 bg-wiki-teal/10">
                <Sparkles size={20} className="text-wiki-teal" />
              </div>
              <h2 className="font-sans text-lg font-bold text-wiki-charcoal">O que você quer descobrir?</h2>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-wiki-text-muted">
                Pergunte sobre reinos, personagens, eventos ou qualquer assunto da wiki.
                Eu respondo só com base nos artigos publicados — sem inventar.
              </p>
              {suggestions.length > 0 && (
                <div className="mt-5 text-left">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-wiki-text-muted">Experimente perguntar</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {suggestions.map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => sendQuestion(s)}
                        className="flex items-center gap-2 rounded-lg border border-wiki-border bg-wiki-surface px-3 py-2 text-left text-sm text-wiki-link transition-colors hover:border-wiki-teal hover:bg-wiki-bg-infobox"
                      >
                        <Sparkles size={13} className="flex-shrink-0 text-wiki-teal" /> {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((m, i) => {
                if (m.role === 'user') {
                  return (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[90%] whitespace-pre-wrap break-words rounded-lg rounded-br-sm bg-wiki-navy px-3.5 py-2 text-sm text-white">
                        {m.content}
                      </div>
                    </div>
                  )
                }
                const isStreaming = sending && i === messages.length - 1
                return (
                  <div key={i} className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-wiki-teal/40 bg-wiki-teal/15">
                      <Sparkles size={14} className="text-wiki-teal" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="rounded-lg rounded-tl-sm border border-wiki-border bg-wiki-surface px-4 py-3">
                        {m.content ? (
                          <div
                            className="wiki-content ask-answer text-sm"
                            onClick={handleContentClick}
                            dangerouslySetInnerHTML={{ __html: renderAssistantMarkdown(m.content, published) }}
                          />
                        ) : isStreaming ? (
                          <div className="flex items-center gap-2 py-1 text-xs text-wiki-text-muted">
                            <Loader size={13} className="animate-spin" /> Consultando os artigos da wiki...
                          </div>
                        ) : null}
                        {isStreaming && m.content && (
                          <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-wiki-teal align-text-bottom" />
                        )}
                      </div>

                      {/* Fontes consultadas */}
                      {!isStreaming && m.content && Array.isArray(m.sources) && m.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-wiki-text-muted">
                          <BookOpen size={11} /> Fontes:
                          {m.sources.map(s => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => navigate(`/article/${s.id}`)}
                              className="rounded border border-wiki-border bg-wiki-bg-sidebar px-1.5 py-0.5 transition-colors hover:border-wiki-teal hover:text-wiki-teal"
                              title={s.code ? `[[${s.code}]]` : s.title}
                            >
                              {s.title}
                            </button>
                          ))}
                        </div>
                      )}

                      {!isStreaming && m.content && (
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyMessage(m, i)}
                            className="inline-flex items-center gap-1 text-[11px] text-wiki-text-muted transition-colors hover:text-wiki-teal"
                          >
                            {copiedIndex === i ? <Check size={11} /> : <Copy size={11} />}
                            {copiedIndex === i ? 'Copiado!' : 'Copiar resposta'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Campo de pergunta fixo na base */}
      <div className="flex-shrink-0 border-t border-wiki-border bg-wiki-surface px-4 py-3 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          {/* Erro */}
          {error && (
            <div className="mb-3 flex items-start gap-2 rounded border border-wiki-red/30 bg-wiki-red/10 px-3 py-2.5 text-xs text-wiki-red">
              <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p>{error}</p>
                {lastErrorRetryable && (
                  <button type="button" onClick={retry} className="mt-1.5 inline-flex items-center gap-1 font-semibold hover:underline">
                    <RotateCcw size={11} /> Tentar novamente
                  </button>
                )}
              </div>
            </div>
          )}

          <form
            onSubmit={e => { e.preventDefault(); sendQuestion(input) }}
            className="rounded-lg border border-wiki-border bg-wiki-surface shadow-sm transition-colors focus-within:border-wiki-navy"
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={600}
              disabled={sending}
              placeholder={articleCode ? 'Pergunte sobre este artigo ou sobre a wiki...' : 'Pergunte algo sobre a wiki... ex: “Que dia o Reino X foi fundado?”'}
              className="w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-sm text-wiki-text placeholder-wiki-silver outline-none disabled:opacity-70"
            />
            <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
              <span className="text-[11px] text-wiki-text-muted">
                {input.length > 500 ? `${input.length}/600 · ` : ''}Enter envia · Shift+Enter quebra linha
              </span>
              {sending ? (
                <button type="button" onClick={stop} className="btn-wiki py-1.5 text-xs">
                  <Square size={12} /> Parar
                </button>
              ) : (
                <button type="submit" disabled={!input.trim()} className="btn-primary py-1.5 text-xs disabled:opacity-50">
                  <Send size={13} /> Perguntar
                </button>
              )}
            </div>
          </form>

          <p className="mt-1.5 text-[11px] leading-relaxed text-wiki-text-muted">
            A IA responde apenas com base nos artigos publicados da Vaha Wiki e cita as fontes.
            Ainda assim, pode conter imprecisões — confira os artigos citados.
          </p>
        </div>
      </div>
    </div>
  )
}
