// ─── Mais: explorar a wiki, sobre, compartilhar e dados offline ──────────────
import { Alert, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import { SectionTitle, StaleBanner } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../../src/lib/theme.js'
import { WIKI_URL, APP_VERSION } from '../../src/lib/config.js'
import { formatDateTime } from '../../../shared/time.js'

const SECTIONS = [
  {
    title: 'Explorar',
    icon: 'compass-outline',
    items: [
      { href: '/timeline', icon: 'time-outline', label: 'Linha do tempo', desc: 'Eventos de todos os artigos em ordem cronológica' },
      { href: '/maps', icon: 'map-outline', label: 'Mapas', desc: 'Mapas com marcadores que levam aos artigos' },
      { href: '/glossary', icon: 'book-outline', label: 'Glossário', desc: 'Definições rápidas dos termos da wiki' },
      { href: '/all', icon: 'list-outline', label: 'Todas as páginas', desc: 'Índice alfabético completo' },
      { href: '/recent', icon: 'trending-up-outline', label: 'Mudanças recentes', desc: 'Artigos atualizados mais recentemente' },
      { href: '/random', icon: 'shuffle-outline', label: 'Artigo aleatório', desc: 'Descubra uma página ao acaso' },
    ],
  },
  {
    title: 'Sobre',
    icon: 'information-circle-outline',
    items: [
      { href: '/about', icon: 'help-circle-outline', label: 'Sobre a Vaha Wiki', desc: 'O que é, como navegar e recursos' },
    ],
  },
]

export default function MoreScreen() {
  const router = useRouter()
  const { articles, maps, categories, refreshing, stale, error, updatedAt, refresh } = useWikiData()

  async function openSite() {
    try { await Linking.openURL(WIKI_URL) } catch { Alert.alert('Não foi possível abrir o site.') }
  }

  async function shareApp() {
    try {
      await Share.share({
        message: `Conheça a Vaha Wiki — a enciclopédia do universo literário: ${WIKI_URL}`,
        title: 'Vaha Wiki',
      })
    } catch { /* compartilhamento cancelado */ }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={st.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.teal} colors={[COLORS.teal]} />}
    >
      <View style={st.inner}>
        <StaleBanner stale={stale} error={error} onRetry={refresh} />

        {SECTIONS.map(section => (
          <View key={section.title} style={{ marginBottom: 18 }}>
            <SectionTitle title={section.title} icon={section.icon} />
            <View style={st.card}>
              {section.items.map((item, i) => (
                <Pressable
                  key={item.href}
                  onPress={() => router.push(item.href)}
                  style={({ pressed }) => [st.row, i > 0 && st.rowBorder, pressed && { backgroundColor: COLORS.sidebar }]}
                  accessibilityRole="button"
                >
                  <View style={st.rowIcon}>
                    <Ionicons name={item.icon} size={18} color={COLORS.navy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.rowLabel}>{item.label}</Text>
                    <Text style={st.rowDesc}>{item.desc}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.faint} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}

        <View style={{ marginBottom: 18 }}>
          <SectionTitle title="Site e aplicativo" icon="share-social-outline" />
          <View style={st.card}>
            <Pressable onPress={openSite} style={({ pressed }) => [st.row, pressed && { backgroundColor: COLORS.sidebar }]} accessibilityRole="button">
              <View style={st.rowIcon}><Ionicons name="globe-outline" size={18} color={COLORS.navy} /></View>
              <View style={{ flex: 1 }}>
                <Text style={st.rowLabel}>Abrir o site</Text>
                <Text style={st.rowDesc} numberOfLines={1}>{WIKI_URL.replace(/^https?:\/\//, '')}</Text>
              </View>
              <Ionicons name="open-outline" size={16} color={COLORS.faint} />
            </Pressable>
            <Pressable onPress={shareApp} style={({ pressed }) => [st.row, st.rowBorder, pressed && { backgroundColor: COLORS.sidebar }]} accessibilityRole="button">
              <View style={st.rowIcon}><Ionicons name="share-outline" size={18} color={COLORS.navy} /></View>
              <View style={{ flex: 1 }}>
                <Text style={st.rowLabel}>Compartilhar a Vaha Wiki</Text>
                <Text style={st.rowDesc}>Envie o link para amigos</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={COLORS.faint} />
            </Pressable>
          </View>
        </View>

        <View style={{ marginBottom: 18 }}>
          <SectionTitle title="Dados no aparelho" icon="cloud-offline-outline" />
          <View style={st.infoCard}>
            <Text style={st.infoText}>
              Os artigos publicados ficam salvos para leitura offline. Ao abrir o app com internet, tudo é atualizado automaticamente.
            </Text>
            <View style={st.statRow}>
              <View style={st.statBox}><Text style={st.statNum}>{articles.length}</Text><Text style={st.statLbl}>artigos</Text></View>
              <View style={st.statBox}><Text style={st.statNum}>{categories.length}</Text><Text style={st.statLbl}>categorias</Text></View>
              <View style={st.statBox}><Text style={st.statNum}>{maps.length}</Text><Text style={st.statLbl}>mapas</Text></View>
            </View>
            <Text style={st.infoMeta}>
              {updatedAt ? `Sincronizado ${formatDateTime(updatedAt)}` : 'Ainda não sincronizado'}
            </Text>
            <Pressable
              onPress={refresh}
              disabled={refreshing}
              style={({ pressed }) => [st.refreshBtn, (pressed || refreshing) && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Ionicons name="refresh-outline" size={15} color={COLORS.white} />
              <Text style={st.refreshBtnText}>{refreshing ? 'Atualizando…' : 'Atualizar dados agora'}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={st.footer}>Vaha Wiki · app {APP_VERSION} · feito para leitura no celular</Text>
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 34 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16 },
  card: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11 },
  rowBorder: { borderTopWidth: 1, borderTopColor: COLORS.borderSoft },
  rowIcon: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#eef3f7',
  },
  rowLabel: { fontSize: 14, fontWeight: '700', color: COLORS.charcoal },
  rowDesc: { fontSize: 12, color: COLORS.muted, marginTop: 1, lineHeight: 17 },

  infoCard: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, padding: 14,
  },
  infoText: { fontSize: 13, color: COLORS.muted, lineHeight: 19 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statBox: {
    flex: 1, alignItems: 'center', backgroundColor: COLORS.sidebar,
    borderRadius: RADIUS.sm, paddingVertical: 9,
  },
  statNum: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  statLbl: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  infoMeta: { fontSize: 11.5, color: COLORS.faint, marginTop: 11 },
  refreshBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: COLORS.navy, borderRadius: RADIUS.sm, paddingVertical: 11, marginTop: 11,
  },
  refreshBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 13.5 },
  footer: { fontSize: 11.5, color: COLORS.faint, textAlign: 'center', marginTop: 4 },
})
