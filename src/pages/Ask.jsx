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
    <div className="animate-fade-in">
      <Seo
        title="Perguntar à IA"
        description="Assistente da Vaha Wiki: pergunte sobre reinos, personagens, eventos e receba respostas baseadas nos artigos publicados, com fontes."
        path="/ask"
      />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted print:hidden">
        <button type="button" onClick={() => navigate('/')} className="wiki-link">Início</button>
        <span>/</span>
        <span className="text-wiki-charcoal font-medium">Perguntar à IA</span>
      </div>

      <div className="p-5 max-w-3xl">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 flex-wrap pb-2 border-b border-wiki-border mb-4">
          <div>
            <h1 className="text-2xl font-bold text-wiki-charcoal font-sans flex items-center gap-2">
              <Sparkles size={22} className="text-wiki-teal" /> Perguntar à Vaha
            </h1>
            <p className="text-xs text-wiki-text-muted mt-1">
              Respostas completas, baseadas nos artigos publicados da wiki — com as fontes citadas e clicáveis.
            </p>
          </div>
          {messages.length > 0 && (
            <button type="button" onClick={clearChat} className="btn-wiki text-xs">
              <Trash2 size={12} /> Limpar conversa
            </button>
          )}
        </div>

        {/* Artigo em foco */}
        {articleCode && (
          <div className="mb-4 flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 border border-wiki-teal/40 bg-wiki-teal/10 text-wiki-teal rounded-full pl-2.5 pr-1.5 py-1">
              <BookOpen size={12} />
              Perguntando no contexto de: <strong className="text-wiki-charcoal">{contextArticle?.title || articleCode}</strong>
              <button type="button" onClick={removeContext} className="ml-1 hover:text-wiki-red p-0.5" title="Remover contexto do artigo" aria-label="Remover contexto">
                <X size={12} />
              </button>
            </span>
          </div>
        )}

        {/* Estado inicial */}
        {messages.length === 0 && (
          <div className="mb-5">
            <div className="border border-wiki-border bg-wiki-bg-infobox rounded p-4 mb-4">
              <p className="text-sm text-wiki-text mb-2">
                Olá! Eu consulto os artigos publicados da Vaha Wiki e monto uma resposta completa:
                resposta direta, contexto, informações relacionadas, fontes e próximos passos.
                Se a wiki não tiver a informação, eu digo — sem inventar.
              </p>
              <ul className="text-xs text-wiki-text-muted space-y-1 list-disc ml-5">
                <li>Exemplo: “Que dia o Reino X foi fundado?”</li>
                <li>Funciona melhor com nomes, lugares, anos e termos que existem na wiki.</li>
                <li>Rascunhos nunca entram no contexto.</li>
              </ul>
            </div>
            {suggestions.length > 0 && (
              <div>
                <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Experimente perguntar</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {suggestions.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendQuestion(s)}
                      className="text-left text-sm border border-wiki-border bg-wiki-surface hover:border-wiki-teal hover:bg-wiki-bg-infobox rounded px-3 py-2 text-wiki-link transition-colors flex items-center gap-2"
                    >
                      <Sparkles size={13} className="text-wiki-teal flex-shrink-0" /> {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mensagens */}
        {messages.length > 0 && (
          <div className="space-y-5 mb-5">
            {messages.map((m, i) => {
              if (m.role === 'user') {
                return (
                  <div key={i} className="flex justify-end">
                    <div className="bg-wiki-navy text-white text-sm rounded-lg rounded-br-sm px-3.5 py-2 max-w-[90%] whitespace-pre-wrap break-words">
                      {m.content}
                    </div>
                  </div>
                )
              }
              const isStreaming = sending && i === messages.length - 1
              return (
                <div key={i} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-wiki-teal/15 border border-wiki-teal/40 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Sparkles size={14} className="text-wiki-teal" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="border border-wiki-border bg-wiki-surface rounded-lg rounded-tl-sm px-4 py-3">
                      {m.content ? (
                        <div
                          className="wiki-content ask-answer text-sm"
                          onClick={handleContentClick}
                          dangerouslySetInnerHTML={{ __html: renderAssistantMarkdown(m.content, published) }}
                        />
                      ) : isStreaming ? (
                        <div className="flex items-center gap-2 text-xs text-wiki-text-muted py-1">
                          <Loader size={13} className="animate-spin" /> Consultando os artigos da wiki...
                        </div>
                      ) : null}
                      {isStreaming && m.content && (
                        <span className="inline-block w-1.5 h-4 bg-wiki-teal animate-pulse align-text-bottom ml-0.5" />
                      )}
                    </div>

                    {/* Fontes consultadas */}
                    {!isStreaming && m.content && Array.isArray(m.sources) && m.sources.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-wiki-text-muted">
                        <BookOpen size={11} /> Fontes:
                        {m.sources.map(s => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => navigate(`/article/${s.id}`)}
                            className="border border-wiki-border bg-wiki-bg-sidebar hover:border-wiki-teal hover:text-wiki-teal rounded px-1.5 py-0.5 transition-colors"
                            title={s.code ? `[[${s.code}]]` : s.title}
                          >
                            {s.title}
                          </button>
                        ))}
                      </div>
                    )}

                    {!isStreaming && m.content && (
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => copyMessage(m, i)}
                          className="inline-flex items-center gap-1 text-[11px] text-wiki-text-muted hover:text-wiki-teal transition-colors"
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

        {/* Erro */}
        {error && (
          <div className="flex items-start gap-2 text-xs text-wiki-red bg-wiki-red/10 border border-wiki-red/30 rounded px-3 py-2.5 mb-3">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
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

        {/* Caixa de pergunta */}
        <form
          onSubmit={e => { e.preventDefault(); sendQuestion(input) }}
          className="border border-wiki-border bg-wiki-surface rounded-lg shadow-sm focus-within:border-wiki-navy transition-colors"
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
            className="w-full bg-transparent px-3.5 pt-3 pb-1 text-sm text-wiki-text placeholder-wiki-silver outline-none resize-none disabled:opacity-70"
          />
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
            <span className="text-[11px] text-wiki-text-muted">
              {input.length > 500 ? `${input.length}/600 · ` : ''}Enter envia · Shift+Enter quebra linha
            </span>
            {sending ? (
              <button type="button" onClick={stop} className="btn-wiki text-xs py-1.5">
                <Square size={12} /> Parar
              </button>
            ) : (
              <button type="submit" disabled={!input.trim()} className="btn-primary text-xs py-1.5 disabled:opacity-50">
                <Send size={13} /> Perguntar
              </button>
            )}
          </div>
        </form>

        <p className="text-[11px] text-wiki-text-muted mt-2 leading-relaxed">
          A IA responde apenas com base nos artigos publicados da Vaha Wiki e cita as fontes.
          Ainda assim, pode conter imprecisões — confira os artigos citados. Encontrou algo errado em um artigo?{' '}
          <button type="button" onClick={() => navigate('/search')} className="wiki-link">Use a busca</button> ou relate o erro na própria página.
        </p>
      </div>
    </div>
  )
}
