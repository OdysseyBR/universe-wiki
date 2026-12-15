// ─── Mapa: imagem com marcadores tocáveis e lista de lugares ─────────────────
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import { Chip, EmptyState, Loading, SectionTitle } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../../src/lib/theme.js'
import { resolveWikiTarget } from '../../../shared/wikilink.js'

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

export default function MapScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const id = String(firstParam(params.id) || '')
  const { width: windowWidth } = useWindowDimensions()
  const { maps, index, universeLabel, loading } = useWikiData()

  const [active, setActive] = useState(-1)
  const [ratio, setRatio] = useState(16 / 10)

  const map = maps.find(m => m.id === id) || null

  const markers = useMemo(() => {
    if (!Array.isArray(map?.markers)) return []
    return map.markers.map(m => ({
      ...m,
      resolved: m?.code ? resolveWikiTarget(m.code, index).article : null,
    }))
  }, [map, index])

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: 'Mapa' }} />
        <View style={st.stateWrap}><Loading label="Carregando mapa…" /></View>
      </>
    )
  }

  if (!map) {
    return (
      <>
        <Stack.Screen options={{ title: 'Mapa' }} />
        <View style={st.stateWrap}>
          <EmptyState
            icon="map-outline"
            title="Mapa não encontrado"
            message="Este mapa não existe ou ainda não foi carregado no aparelho."
            actionLabel="Ver todos os mapas"
            onAction={() => router.replace('/maps')}
          />
        </View>
      </>
    )
  }

  const uni = universeLabel(map.universe)
  const activeMarker = active >= 0 ? markers[active] : null

  // Largura máxima do conteúdo (mesma do MAX_WIDTH), para limitar o mapa.
  const contentWidth = Math.min(windowWidth - 32, MAX_WIDTH)

  return (
    <>
      <Stack.Screen options={{ title: map.title || 'Mapa' }} />
      <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={st.scroll}>
        <View style={st.inner}>
          <Text style={st.title}>{map.title}</Text>
          {!!map.description && <Text style={st.desc}>{map.description}</Text>}
          {!!uni && (
            <View style={st.uniBadge}>
              <Ionicons name="globe-outline" size={11} color={COLORS.tealDark} />
              <Text style={st.uniText}>{uni}</Text>
            </View>
          )}

          {!map.image ? (
            <EmptyState
              icon="image-outline"
              title="Este mapa ainda não tem imagem"
              message={markers.length
                ? 'Os marcadores estão listados abaixo.'
                : 'Volte mais tarde ou veja outros mapas.'}
              actionLabel="Ver todos os mapas"
              onAction={() => router.push('/maps')}
            />
          ) : (
            <View style={[st.canvas, { aspectRatio: ratio, maxWidth: contentWidth }]}>
              <Image
                source={{ uri: map.image }}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
                transition={150}
                onLoad={(e) => {
                  const src = e?.source
                  if (src?.width > 0 && src?.height > 0) setRatio(src.width / src.height)
                }}
                accessibilityLabel={map.title || 'Mapa'}
              />
              {markers.map((m, i) => {
                const isActive = i === active
                const left = Math.min(100, Math.max(0, Number(m.x) || 0))
                const top = Math.min(100, Math.max(0, Number(m.y) || 0))
                return (
                  <Pressable
                    key={i}
                    onPress={() => setActive(isActive ? -1 : i)}
                    hitSlop={8}
                    style={[
                      st.marker,
                      { left: `${left}%`, top: `${top}%` },
                      isActive
                        ? { backgroundColor: COLORS.gold, borderColor: '#fff' }
                        : m.resolved
                          ? { backgroundColor: COLORS.navy, borderColor: '#fff' }
                          : { backgroundColor: COLORS.muted, borderColor: '#fff' },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={m.label || m.code || `Marcador ${i + 1}`}
                  >
                    <Ionicons name="location" size={15} color={isActive ? COLORS.charcoal : COLORS.white} />
                  </Pressable>
                )
              })}
            </View>
          )}

          {!!markers.length && !!activeMarker && (
            <View style={st.activeCard}>
              <View style={st.activeIcon}>
                <Ionicons name="location" size={16} color={COLORS.tealDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={st.activeTitle}>
                  {activeMarker.label || activeMarker.resolved?.title || activeMarker.code || 'Marcador'}
                </Text>
                {!!activeMarker.label && !!activeMarker.resolved && activeMarker.label !== activeMarker.resolved.title && (
                  <Text style={st.activeSub}>{activeMarker.resolved.title}</Text>
                )}
                {activeMarker.resolved ? (
                  <Pressable
                    onPress={() => router.push(`/article/${activeMarker.resolved.id}`)}
                    style={({ pressed }) => [st.activeLink, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="document-text-outline" size={12} color={COLORS.link} />
                    <Text style={st.activeLinkText}>Abrir artigo: {activeMarker.resolved.title}</Text>
                    <Ionicons name="arrow-forward" size={12} color={COLORS.link} />
                  </Pressable>
                ) : (
                  <Text style={st.activeSub}>
                    {activeMarker.code
                      ? `Menção [[${activeMarker.code}]] não corresponde a nenhum artigo publicado.`
                      : 'Marcador sem artigo vinculado.'}
                  </Text>
                )}
              </View>
              <Pressable onPress={() => setActive(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fechar marcador">
                <Ionicons name="close" size={17} color={COLORS.muted} />
              </Pressable>
            </View>
          )}

          {markers.length > 0 && (
            <View style={{ marginTop: 22 }}>
              <SectionTitle title={`Marcadores (${markers.length})`} icon="location-outline" />
              <View style={st.markersList}>
                {markers.map((m, i) => {
                  const label = m.label || m.resolved?.title || m.code || `Marcador ${i + 1}`
                  const isActive = i === active
                  return (
                    <View key={i} style={[st.markerRow, isActive && st.markerRowActive]}>
                      <Pressable
                        onPress={() => setActive(isActive ? -1 : i)}
                        hitSlop={8}
                        style={st.markerNum}
                        accessibilityRole="button"
                        accessibilityLabel={`Mostrar marcador ${i + 1} no mapa`}
                      >
                        <Text style={st.markerNumText}>#{i + 1}</Text>
                      </Pressable>
                      {m.resolved ? (
                        <Pressable
                          onPress={() => router.push(`/article/${m.resolved.id}`)}
                          style={{ flex: 1 }}
                          accessibilityRole="button"
                        >
                          <Text style={st.markerTitle} numberOfLines={1}>{label}</Text>
                          {!!m.label && m.label !== m.resolved.title && (
                            <Text style={st.markerSub} numberOfLines={1}>{m.resolved.title}</Text>
                          )}
                        </Pressable>
                      ) : (
                        <Text style={[st.markerTitle, { color: COLORS.muted }]} numberOfLines={1}>{label}</Text>
                      )}
                      {m.resolved && <Ionicons name="chevron-forward" size={15} color={COLORS.faint} />}
                    </View>
                  )
                })}
              </View>
            </View>
          )}

          <Pressable onPress={() => router.push('/maps')} style={st.backLink} accessibilityRole="button">
            <Ionicons name="arrow-back" size={13} color={COLORS.teal} />
            <Text style={st.backLinkText}>Voltar aos mapas</Text>
          </Pressable>
        </View>
      </ScrollView>
    </>
  )
}

const st = StyleSheet.create({
  stateWrap: { flex: 1, backgroundColor: COLORS.bg, padding: 20, justifyContent: 'center' },
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.charcoal, lineHeight: 28 },
  desc: { fontSize: 13.5, color: COLORS.muted, lineHeight: 20, marginTop: 4 },
  uniBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3, marginTop: 8, marginBottom: 12,
  },
  uniText: { fontSize: 11.5, fontWeight: '600', color: COLORS.tealDark },

  canvas: {
    width: '100%', backgroundColor: COLORS.sidebar, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.md, overflow: 'hidden',
  },
  marker: {
    position: 'absolute', width: 30, height: 30, marginLeft: -15, marginTop: -15,
    borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
    elevation: 3, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 2 },
  },

  activeCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: COLORS.infobox, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.md, padding: 12, marginTop: 12,
  },
  activeIcon: {
    width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  activeTitle: { fontSize: 14.5, fontWeight: '700', color: COLORS.charcoal },
  activeSub: { fontSize: 12, color: COLORS.muted, marginTop: 2, lineHeight: 17 },
  activeLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  activeLinkText: { fontSize: 12.5, fontWeight: '600', color: COLORS.link, textDecorationLine: 'underline' },

  markersList: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, overflow: 'hidden',
  },
  markerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingHorizontal: 11, paddingVertical: 9,
    borderTopWidth: 1, borderTopColor: COLORS.borderSoft,
  },
  markerRowActive: { backgroundColor: COLORS.tealTint },
  markerNum: { paddingVertical: 2, paddingHorizontal: 2 },
  markerNumText: { fontSize: 11.5, fontWeight: '700', color: COLORS.muted, fontFamily: 'monospace' },
  markerTitle: { flex: 1, fontSize: 13.5, fontWeight: '600', color: COLORS.link },
  markerSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },

  backLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 20 },
  backLinkText: { fontSize: 13, fontWeight: '600', color: COLORS.teal },
})
