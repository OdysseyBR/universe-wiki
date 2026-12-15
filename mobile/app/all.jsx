// ─── Todas as páginas: índice alfabético com busca e filtro por universo ─────
import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../src/context/WikiDataContext.jsx'
import { EmptyState, SearchBar, StaleBanner, SkeletonList } from '../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../src/lib/theme.js'
import { groupGlossaryEntries } from '../../shared/glossary.js'
import { normalizeText } from '../../shared/search.js'

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

export default function AllPagesScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const {
    articles, categoryLabel, universeLabel, loading, refreshing, stale, error, refresh,
  } = useWikiData()
  const [q, setQ] = useState('')
  const [uni, setUni] = useState('')

  // /all?uni=vaha (atalho da tela inicial).
  const paramUni = firstParam(params.uni)
  useEffect(() => {
    if (typeof paramUni === 'string' && paramUni) setUni(paramUni)
  }, [paramUni])

  const filtered = useMemo(() => {
    const term = normalizeText(q)
    const tokens = term.split(/\s+/).filter(Boolean)
    return articles
      .filter(a => {
        if (uni && (a.universe || 'geral') !== uni) return false
        if (!tokens.length) return true
        const haystack = normalizeText(`${a.title || ''} ${a.code || ''} ${(a.tags || []).join(' ')} ${categoryLabel(a.category)}`)
        return tokens.every(t => haystack.includes(t))
      })
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR'))
  }, [articles, q, uni, categoryLabel])

  const groups = useMemo(() => groupGlossaryEntries(filtered), [filtered])
  const uniLabel = uni ? (universeLabel(uni) || uni) : ''
  const hasFilter = Boolean(q.trim() || uni)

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

        <SearchBar
          value={q}
          onChangeText={setQ}
          placeholder="Filtrar por título, código, tag ou categoria…"
          onClear={() => setQ('')}
        />

        {!!uni && (
          <View style={st.filterBar}>
            <View style={st.filterChip}>
              <Ionicons name="globe-outline" size={12} color={COLORS.tealDark} />
              <Text style={st.filterText}>{uniLabel}</Text>
              <Pressable onPress={() => setUni('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remover filtro de universo">
                <Ionicons name="close-circle" size={15} color={COLORS.tealDark} />
              </Pressable>
            </View>
          </View>
        )}

        {loading ? (
          <View style={{ marginTop: 14 }}><SkeletonList count={5} /></View>
        ) : filtered.length === 0 ? (
          <View style={{ marginTop: 14 }}>
            <EmptyState
              icon="list-outline"
              title={hasFilter ? 'Nenhuma página encontrada' : 'Nenhum artigo publicado ainda'}
              message={hasFilter
                ? 'Tente outra palavra ou remova o filtro.'
                : 'As páginas publicadas aparecem aqui em ordem alfabética.'}
              actionLabel={hasFilter ? 'Limpar filtros' : undefined}
              onAction={hasFilter ? () => { setQ(''); setUni('') } : undefined}
            />
          </View>
        ) : (
          <>
            <Text style={st.count}>
              {filtered.length} {filtered.length === 1 ? 'página' : 'páginas'}
              {hasFilter ? ` de ${articles.length}` : ''}
              {uni ? ` · ${uniLabel}` : ''}
            </Text>

            {groups.map(([letter, list]) => (
              <View key={letter} style={st.group}>
                <View style={st.letterHead}>
                  <Text style={st.letterText}>{letter}</Text>
                  <View style={st.letterLine} />
                  <Text style={st.letterCount}>{list.length}</Text>
                </View>
                <View style={st.groupCard}>
                  {list.map((a, i) => (
                    <Pressable
                      key={a.id}
                      onPress={() => router.push(`/article/${a.id}`)}
                      style={({ pressed }) => [st.row, i > 0 && st.rowBorder, pressed && { backgroundColor: COLORS.sidebar }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir artigo ${a.title}`}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={st.rowTitle}>{a.title}</Text>
                        <Text style={st.rowMeta} numberOfLines={1}>
                          {categoryLabel(a.category)}
                          {universeLabel(a.universe) ? ` · ${universeLabel(a.universe)}` : ''}
                          {a.tags?.length ? ` · #${a.tags.slice(0, 3).join(' #')}` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={15} color={COLORS.faint} />
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  filterBar: { flexDirection: 'row', marginTop: 10 },
  filterChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 4,
  },
  filterText: { fontSize: 12, fontWeight: '600', color: COLORS.tealDark },
  count: { fontSize: 12, color: COLORS.muted, fontWeight: '600', marginTop: 12, marginBottom: 10 },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  rowBorder: { borderTopWidth: 1, borderTopColor: COLORS.borderSoft },
  rowTitle: { fontSize: 14, fontWeight: '600', color: COLORS.link, lineHeight: 19 },
  rowMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
})
