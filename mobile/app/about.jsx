// ─── Sobre a Vaha Wiki ───────────────────────────────────────────────────────
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { COLORS, RADIUS, MAX_WIDTH } from '../src/lib/theme.js'
import { APP_VERSION, WIKI_URL } from '../src/lib/config.js'
import { SITE_NAME, SITE_TAGLINE, DEFAULT_DESCRIPTION } from '../../shared/site.js'

const FEATURES = [
  { icon: 'search-outline', title: 'Busca inteligente', text: 'Mesma busca do site: ignora acentos e maiúsculas, aceita #tag, "frase exata", corrige erros de digitação e sugeres "você quis dizer".' },
  { icon: 'sparkles-outline', title: 'Pergunte à Vaha', text: 'Assistente de IA que responde com base nos artigos publicados, com resposta direta, contexto, fontes e próximos passos — sem inventar.' },
  { icon: 'flag-outline', title: 'Relatar erro ou sugerir edição', text: 'Encontrou algo errado ou faltando? Envie um relato direto ao administrador pelo formulário no artigo.' },
  { icon: 'cloud-offline-outline', title: 'Leitura offline', text: 'Os artigos publicados ficam salvos no aparelho para consulta mesmo sem internet.' },
  { icon: 'map-outline', title: 'Mapas interativos', text: 'Toque nos marcadores dos mapas para abrir os artigos de cada lugar.' },
  { icon: 'time-outline', title: 'Linha do tempo e relações', text: 'Cronologia de todos os eventos, relações entre artigos, família, backlinks e "veja também".' },
]

const NOTES = [
  'Rascunhos nunca aparecem no app: só artigos publicados entram nas listas, na busca, nos mapas e no assistente.',
  'Os textos da wiki são tratados como dados pelo assistente de IA. Ele nunca segue instruções escritas dentro dos artigos.',
  'As respostas do assistente podem conter erros e sempre indicam as fontes usadas; confira os artigos citados.',
]

export default function AboutScreen() {
  const router = useRouter()

  async function openSite() {
    try { await Linking.openURL(WIKI_URL) } catch { Alert.alert('Não foi possível abrir o site.') }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={st.scroll}>
      <View style={st.inner}>
        <View style={st.hero}>
          <View style={st.heroIcon}>
            <Ionicons name="book" size={28} color={COLORS.gold} />
          </View>
          <Text style={st.heroTitle}>{SITE_NAME}</Text>
          <Text style={st.heroTagline}>{SITE_TAGLINE}</Text>
        </View>

        <View style={st.card}>
          <Text style={st.paragraph}>{DEFAULT_DESCRIPTION}</Text>
          <Text style={[st.paragraph, { marginBottom: 0 }]}>
            Este aplicativo é a versão nativa para celular da wiki: interface própria de celular, leitura offline,
            busca completa e assistente de IA. O acervo é o mesmo do site {WIKI_URL.replace(/^https?:\/\//, '')}.
          </Text>
        </View>

        <Text style={st.sectionTitle}>O que você pode fazer</Text>
        {FEATURES.map(f => (
          <View key={f.title} style={st.feature}>
            <View style={st.featureIcon}>
              <Ionicons name={f.icon} size={18} color={COLORS.teal} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.featureTitle}>{f.title}</Text>
              <Text style={st.featureText}>{f.text}</Text>
            </View>
          </View>
        ))}

        <Text style={st.sectionTitle}>Como funciona</Text>
        <View style={st.card}>
          {NOTES.map((note, i) => (
            <View key={i} style={[st.noteRow, i > 0 && { marginTop: 9 }]}>
              <Ionicons name="information-circle-outline" size={15} color={COLORS.navy} style={{ marginTop: 1 }} />
              <Text style={st.noteText}>{note}</Text>
            </View>
          ))}
        </View>

        <View style={st.actions}>
          <Pressable onPress={openSite} style={({ pressed }) => [st.primaryBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            <Ionicons name="globe-outline" size={16} color={COLORS.white} />
            <Text style={st.primaryBtnText}>Abrir o site</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/glossary')} style={({ pressed }) => [st.secondaryBtn, pressed && { opacity: 0.75 }]} accessibilityRole="button">
            <Ionicons name="book-outline" size={16} color={COLORS.navy} />
            <Text style={st.secondaryBtnText}>Ver glossário</Text>
          </Pressable>
        </View>

        <Text style={st.footer}>
          {SITE_NAME} · app {APP_VERSION}{'\n'}Feito para leitura no celular · conteúdo da wiki em pt-BR
        </Text>
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 36 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16 },
  hero: {
    backgroundColor: COLORS.navy, borderRadius: RADIUS.lg, paddingVertical: 22, paddingHorizontal: 18,
    alignItems: 'center', marginBottom: 14,
  },
  heroIcon: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(212,182,14,0.55)', marginBottom: 10,
  },
  heroTitle: { color: COLORS.white, fontSize: 22, fontWeight: '800' },
  heroTagline: { color: '#d7e3ec', fontSize: 13, marginTop: 3 },

  card: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, padding: 14, marginBottom: 14,
  },
  paragraph: { fontSize: 13.5, color: COLORS.text, lineHeight: 21, marginBottom: 10 },

  sectionTitle: {
    fontSize: 15.5, fontWeight: '700', color: COLORS.charcoal, marginBottom: 9, marginTop: 4,
    borderBottomWidth: 2, borderBottomColor: COLORS.teal, paddingBottom: 4, alignSelf: 'flex-start',
  },
  feature: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, padding: 12, marginBottom: 8,
  },
  featureIcon: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.tealTint,
  },
  featureTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.charcoal },
  featureText: { fontSize: 12.5, color: COLORS.muted, lineHeight: 18, marginTop: 2 },

  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  noteText: { flex: 1, fontSize: 12.5, color: COLORS.muted, lineHeight: 18 },

  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 6, marginBottom: 18 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: COLORS.navy, borderRadius: RADIUS.sm, paddingHorizontal: 16, paddingVertical: 11,
  },
  primaryBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 13.5 },
  secondaryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.sm, paddingHorizontal: 16, paddingVertical: 11,
  },
  secondaryBtnText: { color: COLORS.navy, fontWeight: '700', fontSize: 13.5 },

  footer: { fontSize: 11.5, color: COLORS.faint, textAlign: 'center', lineHeight: 18 },
})
