// ─── Mapas: lista de mapas com imagem e marcadores ───────────────────────────
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import { EmptyState, StaleBanner, SkeletonList } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../../src/lib/theme.js'

export default function MapsScreen() {
  const router = useRouter()
  const { maps, universeLabel, loading, refreshing, stale, error, refresh } = useWikiData()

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
          Mapas dos territórios e regiões dos universos. Toque em um mapa para ver os marcadores e abrir os artigos ligados a cada lugar.
        </Text>

        {loading ? (
          <SkeletonList count={3} />
        ) : maps.length === 0 ? (
          <EmptyState
            icon="map-outline"
            title="Nenhum mapa cadastrado"
            message="Os administradores podem criar mapas com marcadores que apontam para artigos da wiki."
          />
        ) : (
          maps.map(map => {
            const uni = universeLabel(map.universe)
            const markerCount = Array.isArray(map.markers) ? map.markers.length : 0
            return (
              <Pressable
                key={map.id}
                onPress={() => router.push(`/maps/${map.id}`)}
                style={({ pressed }) => [st.card, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={`Abrir mapa ${map.title || ''}`}
              >
                {!!map.image ? (
                  <Image
                    source={{ uri: map.image }}
                    style={st.thumb}
                    contentFit="cover"
                    transition={150}
                    accessibilityLabel={map.title || 'Mapa'}
                  />
                ) : (
                  <View style={[st.thumb, st.thumbEmpty]}>
                    <Ionicons name="map-outline" size={28} color={COLORS.faint} />
                  </View>
                )}
                <View style={st.cardBody}>
                  <View style={st.cardHead}>
                    <Text style={st.cardTitle} numberOfLines={2}>{map.title || 'Mapa sem título'}</Text>
                    <Ionicons name="chevron-forward" size={17} color={COLORS.faint} />
                  </View>
                  {!!map.description && (
                    <Text style={st.cardDesc} numberOfLines={3}>{map.description}</Text>
                  )}
                  <View style={st.metaRow}>
                    {!!uni && (
                      <View style={st.uniBadge}>
                        <Ionicons name="globe-outline" size={10} color={COLORS.tealDark} />
                        <Text style={st.uniText}>{uni}</Text>
                      </View>
                    )}
                    <View style={st.countBadge}>
                      <Ionicons name="location-outline" size={11} color={COLORS.navy} />
                      <Text style={st.countText}>
                        {markerCount} {markerCount === 1 ? 'marcador' : 'marcadores'}
                      </Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            )
          })
        )}
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  intro: { fontSize: 13, color: COLORS.muted, lineHeight: 19, marginBottom: 14 },

  card: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, overflow: 'hidden', marginBottom: 12,
  },
  thumb: { width: '100%', height: 150, backgroundColor: COLORS.sidebar },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { flex: 1, fontSize: 15.5, fontWeight: '700', color: COLORS.link, lineHeight: 20 },
  cardDesc: { fontSize: 12.5, color: COLORS.muted, lineHeight: 18, marginTop: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 9 },
  uniBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2.5,
  },
  uniText: { fontSize: 11, fontWeight: '600', color: COLORS.tealDark },
  countBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#e8eef3', borderWidth: 1, borderColor: '#c5d3df',
    borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2.5,
  },
  countText: { fontSize: 11, fontWeight: '600', color: COLORS.navy },
})
