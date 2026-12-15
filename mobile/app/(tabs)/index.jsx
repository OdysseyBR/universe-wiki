// ─── Início: boas-vindas, atalhos, universos, categorias e recentes ──────────
import { useMemo } from 'react'
import {
  Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import ArticleCard from '../../src/components/ArticleCard.jsx'
import { SectionTitle, StaleBanner, SkeletonList, EmptyState } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, SHADOW, MAX_WIDTH } from '../../src/lib/theme.js'
import { formatRelativeTime } from '../../../shared/time.js'

const QUICK_LINKS = [
  { href: '/timeline', label: 'Linha do tempo', icon: 'time-outline' },
  { href: '/maps', label: 'Mapas', icon: 'map-outline' },
  { href: '/glossary', label: 'Glossário', icon: 'book-outline' },
  { href: '/all', label: 'Todas as páginas', icon: 'list-outline' },
  { href: '/recent', label: 'Mudanças recentes', icon: 'trending-up-outline' },
  { href: '/random', label: 'Artigo aleatório', icon: 'shuffle-outline' },
]

// Ícone (Ionicons) por categoria; categorias customizadas usam o ícone padrão.
const CATEGORY_ICONS = {
  universo: 'planet-outline',
  geografia: 'earth-outline',
  'reinos-e-nacoes': 'flag-outline',
  'cidades-e-vilas': 'business-outline',
  locais: 'location-outline',
  personagens: 'people-outline',
  'familias-e-dinastias': 'ribbon-outline',
  'povos-e-racas': 'people-circle-outline',
  criaturas: 'paw-outline',
  historia: 'hourglass-outline',
  cronologia: 'hourglass-outline',
  'guerras-e-conflitos': 'flash-outline',
  'politica-e-governo': 'library-outline',
  organizacoes: 'briefcase-outline',
  religiao: 'flower-outline',
  magia: 'sparkles-outline',
  runas: 'key-outline',
  idiomas: 'chatbubbles-outline',
  'cultura-e-sociedade': 'color-palette-outline',
  'economia-e-comercio': 'cash-outline',
  militar: 'shield-outline',
  'armas-e-equipamentos': 'flash-outline',
  'objetos-e-artefatos': 'diamond-outline',
  'flora-e-fauna': 'leaf-outline',
  eventos: 'calendar-outline',
}

function categoryIcon(id) {
  return CATEGORY_ICONS[id] || 'document-text-outline'
}

export default function HomeScreen() {
  const router = useRouter()
  const {
    articles, categories, universes, loading, refreshing, stale, error,
    refresh, categoryLabel, universeLabel,
  } = useWikiData()

  const stats = useMemo(() => ({
    articles: articles.length,
    categories: new Set(articles.map(a => a.category).filter(Boolean)).size,
    universes: new Set(articles.map(a => a.universe || 'geral')).size,
  }), [articles])

  const categoriesWithCount = useMemo(() => {
    const counts = new Map()
    for (const a of articles) {
      if (a.category) counts.set(a.category, (counts.get(a.category) || 0) + 1)
    }
    return categories
      .filter(c => counts.get(c.id))
      .map(c => ({ ...c, count: counts.get(c.id) }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))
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

  const recent = articles.slice(0, 6)
  const lastUpdated = articles[0] ? formatRelativeTime(articles[0].updatedAt) : ''

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={st.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.teal} colors={[COLORS.teal]} />}
    >
      <View style={st.inner}>
        <StaleBanner stale={stale} error={error} onRetry={refresh} />

        {/* Boas-vindas */}
        <View style={st.hero}>
          <View style={st.heroIcon}>
            <Ionicons name="book" size={26} color={COLORS.gold} />
          </View>
          <Text style={st.heroTitle}>Bem-vindo ao Vaha Wiki</Text>
          <Text style={st.heroSub}>
            {loading
              ? 'Carregando a enciclopédia…'
              : `A enciclopédia do universo literário — ${stats.articles} ${stats.articles === 1 ? 'artigo publicado' : 'artigos publicados'} em ${stats.categories} ${stats.categories === 1 ? 'categoria' : 'categorias'} e ${stats.universes} ${stats.universes === 1 ? 'universo' : 'universos'}.`}
          </Text>
          {!!lastUpdated && <Text style={st.heroMeta}>Última atualização {lastUpdated}</Text>}
        </View>

        {/* Atalho de busca */}
        <Pressable
          onPress={() => router.push('/search')}
          style={({ pressed }) => [st.searchShortcut, pressed && { opacity: 0.85 }]}
          accessibilityRole="search"
          accessibilityLabel="Buscar na wiki"
        >
          <Ionicons name="search" size={18} color={COLORS.muted} />
          <Text style={st.searchPlaceholder}>Buscar artigos, tags, frases exatas…#</Text>
        </Pressable>

        {/* Assistente */}
        <Pressable
          onPress={() => router.push('/ask')}
          style={({ pressed }) => [st.askCard, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
        >
          <View style={st.askIcon}>
            <Ionicons name="sparkles" size={20} color={COLORS.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={st.askTitle}>Pergunte à Vaha</Text>
            <Text style={st.askText}>Respostas completas baseadas nos artigos publicados, com fontes citadas.</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={COLORS.teal} />
        </Pressable>

        {loading ? (
          <View style={{ marginTop: 18 }}>
            <SkeletonList count={4} />
          </View>
        ) : articles.length === 0 ? (
          error ? null : (
            <EmptyState
              icon="file-tray-outline"
              title="Nenhum artigo publicado ainda"
              message="Quando a wiki tiver artigos publicados, eles aparecem aqui."
            />
          )
        ) : (
          <>
            {/* Universos */}
            {universesWithCount.length > 0 && (
              <View style={st.block}>
                <SectionTitle title="Universos" icon="globe-outline" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
                  {universesWithCount.map(u => (
                    <Pressable
                      key={u.id}
                      onPress={() => router.push({ pathname: '/all', params: { uni: u.id } })}
                      style={({ pressed }) => [st.universeChip, pressed && { opacity: 0.8 }]}
                      accessibilityRole="button"
                    >
                      <Text style={st.universeChipLabel}>{u.label}</Text>
                      <Text style={st.universeChipCount}>{u.count}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Atualizados recentemente */}
            <View style={st.block}>
              <SectionTitle title="Atualizados recentemente" actionLabel="Ver todos" onAction={() => router.push('/recent')} />
              {recent.map(a => (
                <ArticleCard
                  key={a.id}
                  article={a}
                  onPress={() => router.push(`/article/${a.id}`)}
                  categoryLabel={categoryLabel(a.category)}
                  universeLabel={universeLabel(a.universe)}
                  showUpdated
                />
              ))}
            </View>

            {/* Exploração rápida */}
            <View style={st.block}>
              <SectionTitle title="Exploração rápida" icon="compass-outline" />
              <View style={st.quickGrid}>
                {QUICK_LINKS.map(item => (
                  <Pressable
                    key={item.href}
                    onPress={() => router.push(item.href)}
                    style={({ pressed }) => [st.quickItem, pressed && { backgroundColor: COLORS.infobox }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name={item.icon} size={17} color={COLORS.teal} />
                    <Text style={st.quickLabel} numberOfLines={1}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Categorias */}
            <View style={st.block}>
              <SectionTitle title="Categorias" icon="folder-open-outline" />
              <View style={st.catCard}>
                {categoriesWithCount.map((c, i) => (
                  <Pressable
                    key={c.id}
                    onPress={() => router.push(`/category/${c.id}`)}
                    style={({ pressed }) => [st.catRow, i > 0 && st.catRowBorder, pressed && { backgroundColor: COLORS.sidebar }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name={categoryIcon(c.id)} size={17} color={COLORS.navy} />
                    <Text style={st.catLabel} numberOfLines={1}>{c.label}</Text>
                    <Text style={st.catCount}>{c.count}</Text>
                    <Ionicons name="chevron-forward" size={14} color={COLORS.faint} />
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        )}
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16 },

  hero: {
    backgroundColor: COLORS.navy,
    borderRadius: RADIUS.lg,
    padding: 18,
    marginBottom: 12,
    ...SHADOW,
  },
  heroIcon: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(212,182,14,0.55)', marginBottom: 10,
  },
  heroTitle: { color: COLORS.white, fontSize: 21, fontWeight: '800', letterSpacing: 0.2 },
  heroSub: { color: '#d7e3ec', fontSize: 13, lineHeight: 19, marginTop: 5 },
  heroMeta: { color: '#a9c0d2', fontSize: 11.5, marginTop: 8, fontWeight: '600' },

  searchShortcut: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 12, marginBottom: 10,
  },
  searchPlaceholder: { color: COLORS.faint, fontSize: 14, flex: 1 },

  askCard: {
    flexDirection: 'row', alignItems: 'center', gap: 11,
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.md, padding: 13, marginBottom: 4,
  },
  askIcon: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: '#b9d6d6',
  },
  askTitle: { fontSize: 14.5, fontWeight: '700', color: COLORS.tealDark },
  askText: { fontSize: 12, color: COLORS.muted, lineHeight: 17, marginTop: 1 },

  block: { marginTop: 20 },

  universeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.pill, paddingLeft: 13, paddingRight: 6, paddingVertical: 7,
  },
  universeChipLabel: { fontSize: 13, fontWeight: '600', color: COLORS.link },
  universeChipCount: {
    fontSize: 11, fontWeight: '700', color: COLORS.tealDark, backgroundColor: COLORS.tealTint,
    borderRadius: RADIUS.pill, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden',
  },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickItem: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    width: '48.6%', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.sm, paddingHorizontal: 11, paddingVertical: 11,
  },
  quickLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.link, flex: 1 },

  catCard: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, overflow: 'hidden',
  },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 11 },
  catRowBorder: { borderTopWidth: 1, borderTopColor: COLORS.borderSoft },
  catLabel: { flex: 1, fontSize: 13.5, color: COLORS.link, fontWeight: '600' },
  catCount: { fontSize: 11.5, color: COLORS.muted, fontWeight: '700' },
})
