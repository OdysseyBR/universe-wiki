// ─── Categoria: todos os artigos publicados de uma categoria ─────────────────
import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import ArticleCard from '../../src/components/ArticleCard.jsx'
import { Chip, EmptyState, StaleBanner, SkeletonList } from '../../src/components/ui.jsx'
import { COLORS, MAX_WIDTH } from '../../src/lib/theme.js'

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

export default function CategoryScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const cat = String(firstParam(params.cat) || '')
  const {
    articles, categoryLabel, universeLabel, loading, refreshing, stale, error, refresh,
  } = useWikiData()
  const [universe, setUniverse] = useState('')

  const label = categoryLabel(cat)

  const all = useMemo(() => articles
    .filter(a => a.category === cat)
    .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR')), [articles, cat])

  // Universos presentes nesta categoria (para filtrar sem sair da tela).
  const universes = useMemo(() => {
    const counts = new Map()
    for (const a of all) {
      const id = a.universe || 'geral'
      counts.set(id, (counts.get(id) || 0) + 1)
    }
    return [...counts.entries()].map(([id, count]) => ({
      id, count, label: universeLabel(id) || (id === 'geral' ? 'Geral' : id),
    }))
  }, [all, universeLabel])

  const list = useMemo(
    () => (universe ? all.filter(a => (a.universe || 'geral') === universe) : all),
    [all, universe],
  )

  return (
    <>
      <Stack.Screen options={{ title: label }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={st.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.teal} colors={[COLORS.teal]} />
        }
      >
        <View style={st.inner}>
          <StaleBanner stale={stale} error={error} onRetry={refresh} />

          <View style={st.head}>
            <View style={st.iconCircle}>
              <Ionicons name="folder-open-outline" size={20} color={COLORS.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.title}>{label}</Text>
              <Text style={st.subtitle}>
                {all.length} {all.length === 1 ? 'artigo publicado' : 'artigos publicados'}
              </Text>
            </View>
          </View>

          {universes.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filterRow}>
              <Chip label="Todos os universos" active={!universe} onPress={() => setUniverse('')} icon="globe-outline" />
              {universes.map(u => (
                <Chip
                  key={u.id}
                  label={u.label}
                  count={u.count}
                  tone="teal"
                  active={universe === u.id}
                  onPress={() => setUniverse(universe === u.id ? '' : u.id)}
                />
              ))}
            </ScrollView>
          )}

          {loading ? (
            <SkeletonList count={4} />
          ) : list.length === 0 ? (
            <EmptyState
              icon="folder-open-outline"
              title={all.length === 0 ? 'Nenhum artigo nesta categoria' : 'Nenhum artigo com esse filtro'}
              message={all.length === 0
                ? 'Quando houver artigos publicados nesta categoria, eles aparecem aqui.'
                : 'Tente outro universo ou remova o filtro.'}
              actionLabel={all.length === 0 ? 'Ver todas as páginas' : 'Limpar filtro'}
              onAction={all.length === 0
                ? () => router.push('/all')
                : () => setUniverse('')}
            />
          ) : (
            list.map(a => (
              <ArticleCard
                key={a.id}
                article={a}
                onPress={() => router.push(`/article/${a.id}`)}
                categoryLabel={label}
                universeLabel={universeLabel(a.universe)}
                showUpdated
              />
            ))
          )}
        </View>
      </ScrollView>
    </>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 12 },
  iconCircle: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#e8eef3', borderWidth: 1, borderColor: '#c5d3df',
  },
  title: { fontSize: 21, fontWeight: '800', color: COLORS.charcoal },
  subtitle: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  filterRow: { gap: 7, paddingBottom: 12, paddingRight: 8 },
})
