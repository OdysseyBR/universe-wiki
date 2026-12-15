// ─── Cartão de artigo (listas, busca, relacionados) ──────────────────────────
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { COLORS, RADIUS } from '../lib/theme.js'
import { stripHtml } from '../../../shared/articleutils.js'
import { formatRelativeTime } from '../../../shared/time.js'

export default function ArticleCard({
  article,
  onPress,
  categoryLabel,
  universeLabel,
  showSummary = true,
  showUpdated = false,
  right,
}) {
  if (!article) return null
  const updated = showUpdated ? formatRelativeTime(article.updatedAt) : ''
  const summary = stripHtml(article.summary || '')
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Abrir artigo ${article.title || ''}`}
      style={({ pressed }) => [st.card, pressed && { backgroundColor: COLORS.sidebar }]}
    >
      <View style={st.content}>
        <View style={st.metaRow}>
          {!!categoryLabel && <Text style={st.category} numberOfLines={1}>{categoryLabel.toUpperCase()}</Text>}
          {!!universeLabel && (
            <View style={st.uniBadge}>
              <Ionicons name="globe-outline" size={9} color={COLORS.teal} />
              <Text style={st.uniText} numberOfLines={1}>{universeLabel}</Text>
            </View>
          )}
          {!!updated && <Text style={st.updated}>{updated}</Text>}
        </View>
        <Text style={st.title} numberOfLines={2}>{article.title}</Text>
        {showSummary && !!summary && (
          <Text style={st.summary} numberOfLines={3}>{summary}</Text>
        )}
        {Array.isArray(article.tags) && article.tags.length > 0 && (
          <View style={st.tags}>
            {article.tags.slice(0, 4).map(tag => (
              <Text key={tag} style={st.tag}>#{tag}</Text>
            ))}
          </View>
        )}
      </View>
      {right !== undefined ? right : (
        <Ionicons name="chevron-forward" size={17} color={COLORS.faint} style={{ marginTop: 4 }} />
      )}
    </Pressable>
  )
}

const st = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  content: { flex: 1, minWidth: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 3 },
  category: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, color: COLORS.muted },
  uniBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: COLORS.tealTint, borderRadius: RADIUS.pill,
    paddingHorizontal: 6, paddingVertical: 1.5, maxWidth: 170,
  },
  uniText: { fontSize: 10, fontWeight: '600', color: COLORS.tealDark },
  updated: { fontSize: 10.5, color: COLORS.faint },
  title: { fontSize: 15.5, fontWeight: '700', color: COLORS.link, lineHeight: 20 },
  summary: { fontSize: 12.5, color: COLORS.muted, lineHeight: 18, marginTop: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  tag: {
    fontSize: 10.5, color: COLORS.muted, backgroundColor: COLORS.sidebar,
    borderWidth: 1, borderColor: COLORS.borderSoft, borderRadius: RADIUS.sm,
    paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden',
  },
})
