// ─── Perguntar à Vaha: assistente de IA do leitor ────────────────────────────
// Conversa com POST {WIKI_URL}/api/ask (streaming). Respostas em Markdown são
// renderizadas com shared/aimarkdown.js + HtmlContent; as menções [[código]]
// e as fontes abrem o artigo dentro do app. Histórico fica salvo no aparelho.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import { EmptyState } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../../src/lib/theme.js'
import { STORAGE_KEYS } from '../../src/lib/config.js'
import { askVaha } from '../../src/lib/askClient.js'
import { buildSuggestions } from '../../../shared/ask.js'
import { renderAssistantMarkdown } from '../../../shared/aimarkdown.js'
import HtmlContent from '../../src/components/HtmlContent.jsx'

const MAX_STORED = 30

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

export default function AskScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const { articles } = useWikiData()

  const [messages, setMessages] = useState([])
  const [hydrated, setHydrated] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [articleCode, setArticleCode] = useState('')
  const [copiedIndex, setCopiedIndex] = useState(-1)

  const messagesRef = useRef(messages)
  const sendingRef = useRef(false)
  const articleCodeRef = useRef(articleCode)
  const abortRef = useRef(null)
  const scrollRef = useRef(null)
  const lastAutoSentRef = useRef('')

  useEffect(() => { messagesRef.current = messages }, [messages])
  useEffect(() => { articleCodeRef.current = articleCode }, [articleCode])

  // Carrega a conversa salva no aparelho.
  useEffect(() => {
    let alive = true
    AsyncStorage.getItem(STORAGE_KEYS.askHistory)
      .then(raw => {
        if (!alive) return
        try {
          const list = JSON.parse(raw || '[]')
          if (Array.isArray(list)) {
            const valid = list
              .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
              .slice(-MAX_STORED)
            messagesRef.current = valid
            setMessages(valid)
          }
        } catch { /* histórico corrompido: ignora */ }
        setHydrated(true)
      })
      .catch(() => { if (alive) setHydrated(true) })
    return () => { alive = false }
  }, [])

  // Persiste a conversa (últimas 30 mensagens).
  useEffect(() => {
    if (!hydrated) return
    AsyncStorage.setItem(STORAGE_KEYS.askHistory, JSON.stringify(messages.slice(-MAX_STORED))).catch(() => {})
  }, [messages, hydrated])

  // Parâmetro ?article=código|id vindo da tela do artigo.
  const paramArticle = firstParam(params.article)
  useEffect(() => {
    if (typeof paramArticle === 'string') setArticleCode(paramArticle)
  }, [paramArticle])

  const contextArticle = useMemo(() => {
    if (!articleCode) return null
    const key = articleCode.toLowerCase()
    return articles.find(a => String(a.code || '').toLowerCase() === key || a.id === articleCode) || null
  }, [articles, articleCode])

  const suggestions = useMemo(() => buildSuggestions(articles, 4), [articles])

  const sendQuestion = useCallback(async (raw, { retry = false } = {}) => {
    const question = String(raw ?? '').replace(/\s+/g, ' ').trim()
    if (!question || sendingRef.current) return
    if (question.length < 2) { setError('Escreva uma pergunta.'); return }
    if (question.length > 600) { setError('A pergunta pode ter no máximo 600 caracteres.'); return }

    setError('')
    setInput('')

    // Histórico: últimas 4 mensagens com conteúdo (sem a pergunta atual).
    let history = messagesRef.current
      .filter(m => m.content && (m.role === 'user' || m.role === 'assistant'))
      .slice(-4)
      .map(({ role, content }) => ({ role, content: content.slice(0, 2000) }))
    if (retry && history.length && history[history.length - 1].role === 'user') {
      history = history.slice(0, -1)
    }

    const base = [...messagesRef.current, { role: 'user', content: question }, { role: 'assistant', content: '' }]
    messagesRef.current = base
    setMessages(base)
    sendingRef.current = true
    setSending(true)

    const controller = new AbortController()
    abortRef.current = controller
    let acc = ''
    let sources = []

    const updateAssistant = (content) => {
      const copy = [...messagesRef.current]
      if (!copy.length) return
      copy[copy.length - 1] = { role: 'assistant', content, sources }
      messagesRef.current = copy
      setMessages(copy)
    }

    try {
      const res = await askVaha({
        question,
        articleCode: articleCodeRef.current || '',
        history,
        signal: controller.signal,
        onDelta: (text) => { acc = text; updateAssistant(text) },
      })
      acc = res.text || acc
      sources = res.sources || []
      updateAssistant(acc)
    } catch (err) {
      const aborted = err?.name === 'AbortError' || controller.signal.aborted
      if (aborted) {
        if (acc) {
          sources = []
          updateAssistant(`${acc}\n\n_(Resposta interrompida.)_`)
        } else {
          const copy = messagesRef.current.slice(0, -1)
          messagesRef.current = copy
          setMessages(copy)
        }
      } else {
        const copy = messagesRef.current.slice(0, -1)
        messagesRef.current = copy
        setMessages(copy)
        setError(err?.message || 'Não foi possível responder agora. Tente novamente.')
      }
    } finally {
      sendingRef.current = false
      setSending(false)
      abortRef.current = null
    }
  }, [])

  // ?q=... → pergunta uma vez e limpa o parâmetro.
  const paramQ = firstParam(params.q)
  useEffect(() => {
    if (typeof paramQ !== 'string') return
    const question = paramQ.trim()
    if (!question || lastAutoSentRef.current === question) return
    lastAutoSentRef.current = question
    try { router.setParams({ q: '' }) } catch { /* sem params */ }
    sendQuestion(question)
  }, [paramQ, sendQuestion, router])

  function stop() {
    abortRef.current?.abort()
  }

  function retry() {
    if (sending) return
    const list = messagesRef.current
    const lastUser = [...list].reverse().find(m => m.role === 'user')
    if (!lastUser) return
    setError('')
    const copy = [...list]
    if (copy.length && copy[copy.length - 1].role === 'user') copy.pop()
    messagesRef.current = copy
    setMessages(copy)
    sendQuestion(lastUser.content, { retry: true })
  }

  function clearChat() {
    if (!messagesRef.current.length) return
    Alert.alert('Limpar conversa', 'Apagar todo o histórico desta conversa?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Limpar',
        style: 'destructive',
        onPress: () => {
          abortRef.current?.abort()
          messagesRef.current = []
          setMessages([])
          setError('')
          setCopiedIndex(-1)
          AsyncStorage.removeItem(STORAGE_KEYS.askHistory).catch(() => {})
        },
      },
    ])
  }

  function removeContext() {
    setArticleCode('')
    try { router.setParams({ article: '' }) } catch { /* sem params */ }
  }

  async function copyMessage(message, index) {
    try {
      await Clipboard.setStringAsync(message.content)
      setCopiedIndex(index)
      setTimeout(() => setCopiedIndex(i => (i === index ? -1 : i)), 1500)
    } catch { /* área de transferência indisponível */ }
  }

  const lastErrorRetryable = Boolean(error) && messages.length > 0 && messages[messages.length - 1].role === 'user'
  const openArticle = useCallback((id) => router.push(`/article/${id}`), [router])

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 0}
    >
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={st.scroll}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          <View style={st.inner}>
            {/* Contexto do artigo */}
            {!!articleCode && (
              <View style={st.contextRow}>
                <View style={st.contextChip}>
                  <Ionicons name="book-outline" size={13} color={COLORS.tealDark} />
                  <Text style={st.contextText} numberOfLines={1}>
                    Perguntando no contexto de: <Text style={{ fontWeight: '700', color: COLORS.charcoal }}>{contextArticle?.title || articleCode}</Text>
                  </Text>
                  <Pressable onPress={removeContext} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remover contexto do artigo">
                    <Ionicons name="close" size={15} color={COLORS.tealDark} />
                  </Pressable>
                </View>
              </View>
            )}

            {/* Estado inicial */}
            {messages.length === 0 && (
              <View>
                <View style={st.introBox}>
                  <Text style={st.introLead}>
                    Olá! Eu consulto os artigos publicados da Vaha Wiki e monto uma resposta completa:
                    resposta direta, contexto, informações relacionadas, fontes e próximos passos.
                    Se a wiki não tiver a informação, eu digo — sem inventar.
                  </Text>
                  <Text style={st.introLi}>• Exemplo: “Que dia o Reino X foi fundado?”</Text>
                  <Text style={st.introLi}>• Funciona melhor com nomes, lugares, anos e termos que existem na wiki.</Text>
                  <Text style={st.introLi}>• Rascunhos nunca entram no contexto.</Text>
                </View>

                {suggestions.length > 0 && (
                  <View style={{ marginTop: 16 }}>
                    <Text style={st.kicker}>Experimente perguntar</Text>
                    {suggestions.map(s => (
                      <Pressable
                        key={s}
                        onPress={() => sendQuestion(s)}
                        style={({ pressed }) => [st.suggestCard, pressed && { backgroundColor: COLORS.sidebar }]}
                        accessibilityRole="button"
                      >
                        <Ionicons name="sparkles-outline" size={15} color={COLORS.teal} />
                        <Text style={st.suggestText}>{s}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}

                {!suggestions.length && articles.length === 0 && (
                  <EmptyState
                    icon="sparkles-outline"
                    title="Ainda sem artigos publicados"
                    message="O assistente responde com base nos artigos publicados da wiki."
                  />
                )}
              </View>
            )}

            {/* Mensagens */}
            {messages.length > 0 && (
              <View>
                <View style={st.toolbar}>
                  <Text style={st.toolbarText}>{messages.length > MAX_STORED ? MAX_STORED : messages.length} {messages.length === 1 ? 'mensagem' : 'mensagens'}</Text>
                  <Pressable onPress={clearChat} style={({ pressed }) => [st.clearBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                    <Ionicons name="trash-outline" size={14} color={COLORS.muted} />
                    <Text style={st.clearBtnText}>Limpar conversa</Text>
                  </Pressable>
                </View>

                {messages.map((m, i) => {
                  if (m.role === 'user') {
                    return (
                      <View key={i} style={st.userRow}>
                        <View style={st.userBubble}>
                          <Text style={st.userText}>{m.content}</Text>
                        </View>
                      </View>
                    )
                  }
                  const isStreaming = sending && i === messages.length - 1
                  const html = m.content ? renderAssistantMarkdown(m.content, articles) : ''
                  return (
                    <View key={i} style={st.assistantRow}>
                      <View style={st.avatar}>
                        <Ionicons name="sparkles" size={15} color={COLORS.teal} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={st.assistantBubble}>
                          {m.content ? (
                            <HtmlContent html={html} onWikiLink={openArticle} compact />
                          ) : isStreaming ? (
                            <View style={st.thinkingRow}>
                              <ActivityIndicator size="small" color={COLORS.teal} />
                              <Text style={st.thinkingText}>Consultando os artigos da wiki…</Text>
                            </View>
                          ) : null}
                          {isStreaming && !!m.content && <View style={st.cursor} />}
                        </View>

                        {!isStreaming && !!m.content && Array.isArray(m.sources) && m.sources.length > 0 && (
                          <View style={st.sourcesRow}>
                            <Ionicons name="book-outline" size={12} color={COLORS.muted} />
                            <Text style={st.sourcesLabel}>Fontes:</Text>
                            {m.sources.map(s => (
                              <Pressable
                                key={s.id}
                                onPress={() => openArticle(s.id)}
                                style={({ pressed }) => [st.sourceChip, pressed && { opacity: 0.7 }]}
                                accessibilityRole="button"
                              >
                                <Text style={st.sourceChipText}>{s.title}</Text>
                              </Pressable>
                            ))}
                          </View>
                        )}

                        {!isStreaming && !!m.content && (
                          <Pressable
                            onPress={() => copyMessage(m, i)}
                            hitSlop={8}
                            style={st.copyBtn}
                            accessibilityRole="button"
                          >
                            <Ionicons name={copiedIndex === i ? 'checkmark' : 'copy-outline'} size={13} color={copiedIndex === i ? COLORS.teal : COLORS.muted} />
                            <Text style={[st.copyText, copiedIndex === i && { color: COLORS.teal }]}>
                              {copiedIndex === i ? 'Copiado!' : 'Copiar resposta'}
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  )
                })}
              </View>
            )}

            {/* Erro */}
            {!!error && (
              <View style={st.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color={COLORS.red} />
                <View style={{ flex: 1 }}>
                  <Text style={st.errorText}>{error}</Text>
                  {lastErrorRetryable && (
                    <Pressable onPress={retry} style={st.retryBtn} accessibilityRole="button">
                      <Ionicons name="refresh-outline" size={13} color={COLORS.red} />
                      <Text style={st.retryText}>Tentar novamente</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}
          </View>
        </ScrollView>

        {/* Caixa de pergunta */}
        <View style={st.composer}>
          <View style={st.composerInner}>
            <TextInput
              style={st.input}
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={600}
              editable={!sending}
              placeholder={articleCode ? 'Pergunte sobre este artigo ou sobre a wiki…' : 'Pergunte algo sobre a wiki… ex: “Que dia o Reino X foi fundado?”'}
              placeholderTextColor={COLORS.faint}
              accessibilityLabel="Sua pergunta"
            />
            {sending ? (
              <Pressable onPress={stop} style={({ pressed }) => [st.sendBtn, st.stopBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Parar resposta">
                <Ionicons name="stop" size={18} color={COLORS.white} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => sendQuestion(input)}
                disabled={!input.trim()}
                style={({ pressed }) => [st.sendBtn, (!input.trim() || pressed) && { opacity: 0.55 }]}
                accessibilityRole="button"
                accessibilityLabel="Enviar pergunta"
              >
                <Ionicons name="arrow-up" size={19} color={COLORS.white} />
              </Pressable>
            )}
          </View>
          <Text style={st.composerHint}>
            {input.length > 500 ? `${input.length}/600 · ` : ''}Respostas geradas com base nos artigos publicados · podem conter erros
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 20 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },

  contextRow: { marginBottom: 12 },
  contextChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '100%',
  },
  contextText: { fontSize: 12, color: COLORS.tealDark, flexShrink: 1 },

  introBox: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.md, padding: 14,
  },
  introLead: { fontSize: 13.5, color: COLORS.text, lineHeight: 20, marginBottom: 8 },
  introLi: { fontSize: 12, color: COLORS.muted, lineHeight: 19 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: COLORS.muted, marginBottom: 8, textTransform: 'uppercase' },
  suggestCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 8,
  },
  suggestText: { flex: 1, fontSize: 13.5, color: COLORS.link, fontWeight: '600' },

  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  toolbarText: { fontSize: 12, color: COLORS.faint },
  clearBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm, paddingHorizontal: 9, paddingVertical: 5,
  },
  clearBtnText: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },

  userRow: { alignItems: 'flex-end', marginBottom: 14 },
  userBubble: {
    backgroundColor: COLORS.navy, borderRadius: RADIUS.md, borderBottomRightRadius: 4,
    paddingHorizontal: 13, paddingVertical: 9, maxWidth: '90%',
  },
  userText: { color: COLORS.white, fontSize: 14, lineHeight: 20 },

  assistantRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginBottom: 16 },
  avatar: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6', marginTop: 2,
  },
  assistantBubble: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, borderTopLeftRadius: 4, paddingHorizontal: 13, paddingTop: 11, paddingBottom: 5,
  },
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  thinkingText: { fontSize: 12.5, color: COLORS.muted },
  cursor: { width: 7, height: 15, backgroundColor: COLORS.teal, borderRadius: 1, marginBottom: 7, opacity: 0.7 },

  sourcesRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 },
  sourcesLabel: { fontSize: 11.5, color: COLORS.muted, marginRight: 1 },
  sourceChip: {
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.sidebar,
    borderRadius: RADIUS.sm, paddingHorizontal: 7, paddingVertical: 3,
  },
  sourceChipText: { fontSize: 11.5, color: COLORS.link, fontWeight: '600' },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, alignSelf: 'flex-start' },
  copyText: { fontSize: 11.5, color: COLORS.muted },

  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: COLORS.redTint, borderWidth: 1, borderColor: '#f0b8b2',
    borderRadius: RADIUS.sm, padding: 11, marginTop: 6,
  },
  errorText: { fontSize: 12.5, color: COLORS.red, lineHeight: 18 },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, alignSelf: 'flex-start' },
  retryText: { fontSize: 12.5, fontWeight: '700', color: COLORS.red },

  composer: {
    borderTopWidth: 1, borderTopColor: COLORS.borderSoft, backgroundColor: COLORS.surface,
    paddingHorizontal: 12, paddingTop: 9, paddingBottom: 8,
  },
  composerInner: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg,
    paddingLeft: 12, paddingRight: 6, paddingVertical: 5, backgroundColor: COLORS.surface,
    width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center',
  },
  input: { flex: 1, fontSize: 14.5, color: COLORS.text, maxHeight: 110, paddingTop: 7, paddingBottom: 7, lineHeight: 20 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.navy },
  stopBtn: { backgroundColor: COLORS.red },
  composerHint: { fontSize: 10.5, color: COLORS.faint, textAlign: 'center', marginTop: 5 },
})
