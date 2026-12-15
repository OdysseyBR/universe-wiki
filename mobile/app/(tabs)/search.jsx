// ─── Buscar: busca completa da wiki no aparelho ──────────────────────────────
// Usa o MESMO módulo de busca do site (shared/search.js): ranking, acentos,
// prefixo, erro de digitação, #tag, "frase exata", filtros por categoria e
// universo, "Você quis dizer" e destaque dos termos no título e no trecho.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import { SearchBar, Chip, SectionTitle, EmptyState, StaleBanner, SkeletonList } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../../src/lib/theme.js'
import { STORAGE_KEYS } from '../../src/lib/config.js'
import { searchWikiArticles, highlightTerms, highlightSegments } from '../../../shared/search.js'

const FIELD_LABELS = {
  summary: 'Resumo',
  content: 'Conteúdo',
  timeline: 'Linha do tempo',
  infobox: 'Infobox',
  lists: 'Tabelas',
  tags: 'Tags',
}

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

function HighlightedText({ text, terms, style, numberOfLines }) {
  const segments = useMemo(() => highlightSegments(text || '', terms), [text, terms])
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {segments.map((seg, i) => (
        seg.match ? <Text key={i} style={st.mark}>{seg.text}</Text> : seg.text
      ))}
    </Text>
  )
}

export default function SearchScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const {
    articles, categories, universes, loading, stale, error, refresh,
    categoryLabel, universeLabel,
  } = useWikiData()

  const [query, setQuery] = useState(() => {
    const q = firstParam(params.q)
    return typeof q === 'string' ? q : ''
  })
  const [category, setCategory] = useState(() => {
    const c = firstParam(params.cat)
    return typeof c === 'string' ? c : ''
  })
  const [universe, setUniverse] = useState(() => {
    const u = firstParam(params.uni)
    return typeof u === 'string' ? u : ''
  })
  const [debounced, setDebounced] = useState(query)
  const [recent, setRecent] = useState([])
  const scrollRef = useRef(null)

  // Parâmetros vindos de outras telas (ex.: /search?q=reino&uni=vaha).
  const paramQ = firstParam(params.q)
  const paramCat = firstParam(params.cat)
  const paramUni = firstParam(params.uni)
  useEffect(() => { if (typeof paramQ === 'string') setQuery(paramQ) }, [paramQ])
  useEffect(() => { if (typeof paramCat === 'string') setCategory(paramCat) }, [paramCat])
  useEffect(() => { if (typeof paramUni === 'string') setUniverse(paramUni) }, [paramUni])

  // Buscas recentes salvas no aparelho.
  useEffect(() => {
    let alive = true
    AsyncStorage.getItem(STORAGE_KEYS.recentSearches)
      .then(raw => {
        if (!alive) return
        const list = JSON.parse(raw || '[]')
        if (Array.isArray(list)) setRecent(list.filter(x => typeof x === 'string').slice(0, 8))
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const rememberSearch = useCallback((raw) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim()
    if (clean.length < 2) return
    setRecent(prev => {
      const next = [clean, ...prev.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8)
      AsyncStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(next)).catch(() => {})
      return next
    })
  }, [])

  // Debounce curto para não recalcular a cada tecla.
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 200)
    return () => clearTimeout(timer)
  }, [query])

  const trimmed = debounced.trim()
  const hasQuery = trimmed.length > 0

  const categoriesWithCount = useMemo(() => {
    const counts = new Map()
    for (const a of articles) if (a.category) counts.set(a.category, (counts.get(a.category) || 0) + 1)
    return categories
      .filter(c => counts.get(c.id))
      .map(c => ({ ...c, count: counts.get(c.id) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  }, [categories, articles])

  const universesWithCount = useMemo(() => {
    const counts = new Map()
    for (const a of articles) {
      const id = a.universe || 'geral'
      counts.set(id, (counts.get(id) || 0) + 1)
    }
    return universes
      .filter(u => counts.get(u.id))
      .map(u => ({ ...u, count: counts.get(u.id) }))
  }, [universes, articles])

  const result = useMemo(() => {
    if (!hasQuery) return null
    return searchWikiArticles(articles, trimmed, { category, universe, limit: 60 })
  }, [articles, trimmed, hasQuery, category, universe])

  const terms = useMemo(() => (result?.parsed ? highlightTerms(result.parsed) : []), [result])

  // Sem texto digitado mas com filtro ativo: navega pelos artigos filtrados.
  const browseList = useMemo(() => {
    if (hasQuery) return []
    if (!category && !universe) return []
    return articles
      .filter(a => (!category || a.category === category) && (!universe || (a.universe || 'geral') === universe))
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR'))
  }, [articles, category, universe, hasQuery])

  // Tags mais usadas nos artigos publicados (sugestões quando a busca está vazia).
  const topTags = useMemo(() => {
    const counts = new Map()
    for (const a of articles) {
      for (const t of a.tags || []) {
        const key = String(t || '').trim()
        if (key) counts.set(key, (counts.get(key) || 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).slice(0, 14)
  }, [articles])

  const hasFilters = Boolean(category || universe)

  function clearQuery() {
    setQuery('')
    setDebounced('')
  }

  function applySuggestion(text) {
    setQuery(text)
    setDebounced(text)
    rememberSearch(text)
    scrollRef.current?.scrollTo({ y: 0, animated: true })
  }

  function openArticle(article) {
    if (trimmed) rememberSearch(trimmed)
    router.push(`/article/${article.id}`)
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={st.scroll}
      keyboardShouldPersistTaps="handled"
    >
      <View style={st.inner}>
        <StaleBanner stale={stale} error={error} onRetry={refresh} />

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por título, código, #tag ou frase…"
          onSubmit={() => rememberSearch(query)}
          onClear={clearQuery}
        />
        <Text style={st.tip}>
          Dicas: use <Text style={st.tipCode}>"frase exata"</Text>, <Text style={st.tipCode}>#tag</Text> ou deixe o app corrigir erros de digitação.
        </Text>

        {/* Filtros por universo */}
        {universesWithCount.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filterRow}>
            <Chip label="Todos os universos" active={!universe} onPress={() => setUniverse('')} icon="globe-outline" />
            {universesWithCount.map(u => (
              <Chip
                key={u.id}
                label={u.label}
                count={u.count}
                active={universe === u.id}
                onPress={() => setUniverse(universe === u.id ? '' : u.id)}
                tone="teal"
              />
            ))}
          </ScrollView>
        )}

        {/* Filtros por categoria */}
        {categoriesWithCount.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filterRow}>
            <Chip label="Todas as categorias" active={!category} onPress={() => setCategory('')} icon="albums-outline" />
            {categoriesWithCount.map(c => (
              <Chip
                key={c.id}
                label={c.label}
                count={c.count}
                active={category === c.id}
                onPress={() => setCategory(category === c.id ? '' : c.id)}
                tone="navy"
              />
            ))}
          </ScrollView>
        )}

        {loading ? (
          <View style={{ marginTop: 14 }}><SkeletonList count={4} /></View>
        ) : !hasQuery ? (
          <>
            {browseList.length > 0 && (
              <View style={st.block}>
                <SectionTitle
                  title={`${browseList.length} ${browseList.length === 1 ? 'artigo' : 'artigos'}${category ? ` em ${categoryLabel(category)}` : ''}${universe ? ` · ${universeLabel(universe) || universe}` : ''}`}
                />
                {browseList.map(a => (
                  <Pressable
                    key={a.id}
                    onPress={() => openArticle(a)}
                    style={({ pressed }) => [st.browseRow, pressed && { backgroundColor: COLORS.sidebar }]}
                    accessibilityRole="button"
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={st.browseTitle}>{a.title}</Text>
                      <Text style={st.browseMeta}>
                        {categoryLabel(a.category)}
                        {a.summary ? ` · ${a.summary}` : ''}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={COLORS.faint} />
                  </Pressable>
                ))}
              </View>
            )}

            {recent.length > 0 && (
              <View style={st.block}>
                <SectionTitle
                  title="Buscas recentes"
                  icon="time-outline"
                  actionLabel="Limpar"
                  onAction={() => {
                    setRecent([])
                    AsyncStorage.removeItem(STORAGE_KEYS.recentSearches).catch(() => {})
                  }}
                />
                <View style={st.wrapChips}>
                  {recent.map(r => (
                    <Chip key={r} label={r} icon="search-outline" onPress={() => applySuggestion(r)} tone="navy" />
                  ))}
                </View>
              </View>
            )}

            {topTags.length > 0 && (
              <View style={st.block}>
                <SectionTitle title="Tags populares" icon="pricetags-outline" />
                <View style={st.wrapChips}>
                  {topTags.map(([tag, count]) => (
                    <Chip
                      key={tag}
                      label={`#${tag}`}
                      count={count}
                      tone="teal"
                      onPress={() => applySuggestion(`#${tag}`)}
                    />
                  ))}
                </View>
              </View>
            )}

            {!hasFilters && recent.length === 0 && topTags.length === 0 && (
              <EmptyState
                icon="search-outline"
                title="Encontre qualquer artigo"
                message="Digite o nome de um personagem, lugar, evento ou uma palavra do texto. A busca ignora acentos e maiúsculas."
              />
            )}
          </>
        ) : !result || result.total === 0 ? (
          <EmptyState
            icon="search-outline"
            title={`Nada encontrado para “${trimmed}”`}
            message={hasFilters
              ? 'Tente remover um dos filtros ou usar menos palavras.'
              : 'Tente menos palavras, verifique a ortografia ou busque por uma #tag.'}
            actionLabel={hasFilters ? 'Limpar filtros' : undefined}
            onAction={hasFilters ? () => { setCategory(''); setUniverse('') } : undefined}
          />
        ) : (
          <View style={st.block}>
            <Text style={st.resultCount}>
              {result.total} {result.total === 1 ? 'resultado' : 'resultados'}
              {hasFilters ? ' com os filtros ativos' : ''}
            </Text>

            {result.relaxed && (
              <View style={st.notice}>
                <Ionicons name="information-circle-outline" size={15} color="#6b5800" />
                <Text style={st.noticeText}>Nenhum artigo casou com todos os termos — mostrando resultados aproximados.</Text>
              </View>
            )}

            {!!result.suggestion && (
              <Pressable
                onPress={() => applySuggestion(result.suggestion)}
                style={({ pressed }) => [st.suggestBox, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
              >
                <Ionicons name="bulb-outline" size={15} color={COLORS.teal} />
                <Text style={st.suggestText}>
                  Você quis dizer: <Text style={st.suggestLink}>{result.suggestion}</Text>?
                </Text>
              </Pressable>
            )}

            {result.results.map(({ article, snippet }) => {
              const uni = universeLabel(article.universe)
              return (
                <Pressable
                  key={article.id}
                  onPress={() => openArticle(article)}
                  style={({ pressed }) => [st.resultCard, pressed && { backgroundColor: COLORS.sidebar }]}
                  accessibilityRole="button"
                >
                  <View style={st.resultMeta}>
                    <Text style={st.resultCat}>{categoryLabel(article.category).toUpperCase()}</Text>
                    {!!uni && (
                      <View style={st.uniBadge}>
                        <Ionicons name="globe-outline" size={9} color={COLORS.teal} />
                        <Text style={st.uniText}>{uni}</Text>
                      </View>
                    )}
                    {article.code && <Text style={st.code}>[[{article.code}]]</Text>}
                  </View>
                  <HighlightedText
                    text={article.title}
                    terms={terms}
                    style={st.resultTitle}
                    numberOfLines={2}
                  />
                  {!!snippet?.text && (
                    <View style={{ marginTop: 4 }}>
                      <Text style={st.snippetField}>{(FIELD_LABELS[snippet.field] || snippet.field || 'Trecho').toUpperCase()}</Text>
                      <HighlightedText
                        text={snippet.text}
                        terms={terms}
                        style={st.snippet}
                        numberOfLines={4}
                      />
                    </View>
                  )}
                  {Array.isArray(article.tags) && article.tags.length > 0 && (
                    <View style={st.tagsRow}>
                      {article.tags.slice(0, 5).map(t => <Text key={t} style={st.tag}>#{t}</Text>)}
                    </View>
                  )}
                </Pressable>
              )
            })}
          </View>
        )}
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 30 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  tip: { fontSize: 11.5, color: COLORS.faint, marginTop: 7, lineHeight: 17 },
  tipCode: { fontWeight: '700', color: COLORS.muted },
  filterRow: { gap: 7, paddingVertical: 10, paddingRight: 8 },
  block: { marginTop: 12 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  browseRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 7,
  },
  browseTitle: { fontSize: 14.5, fontWeight: '700', color: COLORS.link },
  browseMeta: { fontSize: 12, color: COLORS.muted, marginTop: 2, lineHeight: 17 },

  resultCount: { fontSize: 12.5, color: COLORS.muted, fontWeight: '600', marginBottom: 8 },
  notice: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 7,
    backgroundColor: COLORS.goldTint, borderColor: '#ead98a', borderWidth: 1,
    borderRadius: RADIUS.sm, padding: 10, marginBottom: 10,
  },
  noticeText: { flex: 1, fontSize: 12, color: '#6b5800', lineHeight: 17 },
  suggestBox: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: COLORS.tealTint, borderColor: '#b9d6d6', borderWidth: 1,
    borderRadius: RADIUS.sm, padding: 10, marginBottom: 10,
  },
  suggestText: { fontSize: 13, color: COLORS.muted, flex: 1 },
  suggestLink: { color: COLORS.tealDark, fontWeight: '700', textDecorationLine: 'underline' },

  resultCard: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, padding: 13, marginBottom: 9,
  },
  resultMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 3 },
  resultCat: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, color: COLORS.muted },
  uniBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: COLORS.tealTint, borderRadius: RADIUS.pill, paddingHorizontal: 6, paddingVertical: 1.5,
  },
  uniText: { fontSize: 10, color: COLORS.tealDark, fontWeight: '600' },
  code: { fontSize: 10.5, color: COLORS.faint, fontFamily: 'monospace' },
  resultTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.link, lineHeight: 20 },
  mark: { backgroundColor: '#fbf1a8', color: COLORS.charcoal, fontWeight: '700' },
  snippetField: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7, color: COLORS.teal, marginBottom: 1 },
  snippet: { fontSize: 12.5, color: COLORS.muted, lineHeight: 18 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 7 },
  tag: {
    fontSize: 10.5, color: COLORS.muted, backgroundColor: COLORS.sidebar,
    borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.sm,
    paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden',
  },
})
