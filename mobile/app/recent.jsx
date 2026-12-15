// ─── Mudanças recentes: artigos publicados atualizados por último ────────────
import { useMemo } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useWikiData } from '../src/context/WikiDataContext.jsx'
import ArticleCard from '../src/components/ArticleCard.jsx'
import { EmptyState, StaleBanner, SkeletonList } from '../src/components/ui.jsx'
import { COLORS, MAX_WIDTH } from '../src/lib/theme.js'
import { toDate } from '../../shared/time.js'

export default function RecentScreen() {
  const router = useRouter()
  const {
    articles, categoryLabel, universeLabel, loading, refreshing, stale, error, refresh,
  } = useWikiData()

  const sorted = useMemo(() => {
    const ms = (v) => toDate(v)?.getTime() || 0
    return [...articles].sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt) || ms(b.createdAt) - ms(a.createdAt))
  }, [articles])

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={st.scroll}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.teal} colors={[COLORS.teal]} />
      }
    >
      <View style={st.inner}>
        <StaleBanner stale={stale} error={error} onRetry={refresh} />

        <Text style={st.intro}>
          Páginas publicadas recentemente atualizadas ou criadas, da mais nova para a mais antiga.
        </Text>

        {loading ? (
          <SkeletonList count={5} />
        ) : sorted.length === 0 ? (
          <EmptyState
            icon="trending-up-outline"
            title="Nenhuma mudança recente"
            message="Quando os artigos forem publicados ou atualizados, eles aparecem aqui."
          />
        ) : (
          <>
            <Text style={st.count}>
              {sorted.length} {sorted.length === 1 ? 'artigo publicado' : 'artigos publicados'}
            </Text>
            {sorted.map(a => (
              <ArticleCard
                key={a.id}
                article={a}
                onPress={() => router.push(`/article/${a.id}`)}
                categoryLabel={categoryLabel(a.category)}
                universeLabel={universeLabel(a.universe)}
                showUpdated
              />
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
  intro: { fontSize: 13, color: COLORS.muted, lineHeight: 19, marginBottom: 12 },
  count: { fontSize: 12, color: COLORS.muted, fontWeight: '600', marginBottom: 9 },
})
