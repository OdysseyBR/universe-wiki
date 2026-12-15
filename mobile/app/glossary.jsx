// ─── Glossário: termos da wiki + índice alfabético dos artigos ───────────────
import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../src/context/WikiDataContext.jsx'
import { Chip, EmptyState, SearchBar, SectionTitle, StaleBanner, SkeletonList } from '../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../src/lib/theme.js'
import { WIKI_TERMS, glossaryLetter, groupGlossaryEntries, filterWikiTerms } from '../../shared/glossary.js'

function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export default function GlossaryScreen() {
  const router = useRouter()
  const {
    articles, categoryLabel, loading, refreshing, stale, error, refresh,
  } = useWikiData()
  const [q, setQ] = useState('')
  const [letter, setLetter] = useState('')

  const entries = useMemo(() => {
    const term = normalize(q.trim())
    return articles
      .filter(a => {
        if (!term) return true
        return normalize(a.title).includes(term) ||
          normalize(a.code).includes(term) ||
          normalize(a.summary).includes(term)
      })
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR'))
  }, [articles, q])

  const groups = useMemo(() => groupGlossaryEntries(entries), [entries])
  const letters = useMemo(() => groups.map(g => g[0]), [groups])
  const visibleGroups = useMemo(
    () => (letter ? groups.filter(g => g[0] === letter) : groups),
    [groups, letter],
  )
  const wikiTerms = useMemo(() => filterWikiTerms(q), [q])
  const hasQuery = Boolean(q.trim())

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={st.scroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.teal} colors={[COLORS.teal]} />
      }
    >
      <View style={st.inner}>
        <StaleBanner stale={stale} error={error} onRetry={refresh} />

        <Text style={st.intro}>
          Definições rápidas dos termos usados na wiki e índice alfabético de todos os artigos publicados.
        </Text>

        <SearchBar
          value={q}
          onChangeText={(text) => { setQ(text); setLetter('') }}
          placeholder="Buscar termo, artigo ou código…"
          onClear={() => setQ('')}
        />

        {/* Termos da wiki */}
        {wikiTerms.length > 0 && (
          <View style={st.block}>
            <SectionTitle title={`Termos da wiki (${wikiTerms.length})`} icon="book-outline" />
            <View style={st.termsCard}>
              {wikiTerms.map((t, i) => (
                <View key={t.term} style={[st.termRow, i > 0 && st.termRowBorder]}>
                  <Text style={st.termName}>{t.term}</Text>
                  <Text style={st.termDef}>{t.def}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Índice de artigos */}
        {loading ? (
          <View style={st.block}><SkeletonList count={4} /></View>
        ) : entries.length === 0 ? (
          <View style={st.block}>
            <EmptyState
              icon="book-outline"
              title={hasQuery ? `Nada encontrado para “${q.trim()}”` : 'Nenhum artigo publicado ainda'}
              message={hasQuery
                ? wikiTerms.length
                  ? 'Há resultados apenas nos termos da wiki, acima.'
                  : 'Tente outra palavra ou busque pela página Buscar.'
                : 'Quando houver artigos publicados, o índice alfabético aparece aqui.'}
              actionLabel={hasQuery ? 'Limpar busca' : undefined}
              onAction={hasQuery ? () => setQ('') : undefined}
            />
          </View>
        ) : (
          <>
            <View style={st.block}>
              <SectionTitle
                title={`Artigos (${entries.length})${letter ? ` · letra ${letter}` : ''}`}
                icon="list-outline"
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.lettersRow}>
                <Chip label="Todas" active={!letter} onPress={() => setLetter('')} />
                {letters.map(l => (
                  <Chip
                    key={l}
                    label={l}
                    tone="navy"
                    active={letter === l}
                    onPress={() => setLetter(letter === l ? '' : l)}
                    style={{ minWidth: 38, justifyContent: 'center' }}
                  />
                ))}
              </ScrollView>

              {visibleGroups.map(([ltr, list]) => (
                <View key={ltr} style={st.group}>
                  <View style={st.letterHead}>
                    <Text style={st.letterText}>{ltr}</Text>
                    <View style={st.letterLine} />
                    <Text style={st.letterCount}>{list.length}</Text>
                  </View>
                  <View style={st.groupCard}>
                    {list.map((a, i) => (
                      <Pressable
                        key={a.id}
                        onPress={() => router.push(`/article/${a.id}`)}
                        style={({ pressed }) => [st.articleRow, i > 0 && st.articleRowBorder, pressed && { backgroundColor: COLORS.sidebar }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Abrir artigo ${a.title}`}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={st.articleTitle}>{a.title}</Text>
                          <Text style={st.articleMeta} numberOfLines={1}>
                            {categoryLabel(a.category)}
                            {a.code ? ` · [[${a.code}]]` : ''}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={15} color={COLORS.faint} />
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={st.footerHint}>
          {WIKI_TERMS.length} termos explicados · {articles.length} artigos publicados no índice
        </Text>
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  intro: { fontSize: 13, color: COLORS.muted, lineHeight: 19, marginBottom: 12 },
  block: { marginTop: 16 },

  termsCard: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, overflow: 'hidden',
  },
  termRow: { paddingHorizontal: 12, paddingVertical: 10 },
  termRowBorder: { borderTopWidth: 1, borderTopColor: COLORS.borderSoft },
  termName: { fontSize: 13.5, fontWeight: '700', color: COLORS.charcoal },
  termDef: { fontSize: 12.5, color: COLORS.muted, lineHeight: 18, marginTop: 2 },

  lettersRow: { gap: 6, paddingBottom: 12, paddingRight: 8 },
  group: { marginBottom: 14 },
  letterHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  letterText: {
    fontSize: 15, fontWeight: '800', color: COLORS.white, backgroundColor: COLORS.navy,
    width: 28, height: 28, textAlign: 'center', lineHeight: 28, borderRadius: RADIUS.sm, overflow: 'hidden',
  },
  letterLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  letterCount: { fontSize: 11.5, fontWeight: '700', color: COLORS.muted },
  groupCard: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, overflow: 'hidden',
  },
  articleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  articleRowBorder: { borderTopWidth: 1, borderTopColor: COLORS.borderSoft },
  articleTitle: { fontSize: 14, fontWeight: '600', color: COLORS.link, lineHeight: 19 },
  articleMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  footerHint: { fontSize: 11.5, color: COLORS.faint, textAlign: 'center', marginTop: 14 },
})
