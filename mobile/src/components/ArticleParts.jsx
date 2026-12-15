// ─── Partes estruturadas do artigo (infobox, tabelas, relações, família, linha do tempo) ──
import { Image } from 'expo-image'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { COLORS, FONT, RADIUS } from '../lib/theme.js'
import { RELATION_TYPES, resolveRelations, resolveFamily } from '../../../shared/articleutils.js'
import { resolveWikiTarget } from '../../../shared/wikilink.js'

// ─── Infobox ────────────────────────────────────────────────────────────────

export function Infobox({ article }) {
  const images = (article.infoboxImages || []).filter(Boolean)
  const rows = (article.infobox || []).filter(r => r && (r.label || r.value))
  const hasAudio = Boolean(article.infoboxAudio)
  if (!images.length && !rows.length && !hasAudio) return null

  return (
    <View style={st.infobox}>
      <Text style={st.infoTitle}>{article.title}</Text>

      {images.length === 1 && (
        <Image source={{ uri: images[0] }} style={st.imgSingle} contentFit="cover" transition={150} />
      )}
      {images.length === 2 && (
        <View style={st.imgRow}>
          {images.map((uri, i) => (
            <Image key={i} source={{ uri }} style={st.imgHalf} contentFit="cover" transition={150} />
          ))}
        </View>
      )}
      {images.length >= 3 && (
        <>
          <View style={st.imgRow}>
            {images.slice(0, 2).map((uri, i) => (
              <Image key={i} source={{ uri }} style={st.imgHalfSmall} contentFit="cover" transition={150} />
            ))}
          </View>
          <Image source={{ uri: images[2] }} style={st.imgWide} contentFit="cover" transition={150} />
        </>
      )}

      {hasAudio && (
        <View style={st.audioRow}>
          <Ionicons name="musical-notes-outline" size={13} color={COLORS.muted} />
          <Text style={st.audioText}>Este artigo tem áudio — abra no site para ouvir.</Text>
        </View>
      )}

      {rows.map((row, i) => {
        if (row.type === 'section') {
          return (
            <View key={i} style={st.infoSection}>
              <Text style={st.infoSectionText}>{row.label}</Text>
            </View>
          )
        }
        const isSub = row.type === 'sub'
        return (
          <View key={i} style={st.infoRow}>
            <Text style={[st.infoLabel, isSub && st.infoLabelSub]}>
              {isSub ? `• ${row.label || ''}` : row.label}
            </Text>
            <Text style={st.infoValue}>{row.value}</Text>
          </View>
        )
      })}
    </View>
  )
}

// ─── Listas detalhadas (tabelas) ────────────────────────────────────────────

export function RichLists({ lists }) {
  const usable = (lists || []).filter(l => l && Array.isArray(l.columns) && l.columns.length)
  if (!usable.length) return null
  return (
    <View style={{ marginTop: 18 }}>
      {usable.map((list, li) => (
        <View key={li} style={{ marginBottom: 18 }}>
          {!!list.title && <Text style={st.listTitle}>{list.title}</Text>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={st.table}>
              <View style={[st.tr, { backgroundColor: COLORS.navy }]}>
                {list.columns.map((col, ci) => (
                  <View key={ci} style={[st.td, st.tdHeader]}>
                    <Text style={st.tdHeaderText}>{col.name || `Coluna ${ci + 1}`}</Text>
                  </View>
                ))}
              </View>
              {(list.rows || []).map((row, ri) => (
                <View key={ri} style={[st.tr, { backgroundColor: ri % 2 === 0 ? COLORS.surface : COLORS.sidebar }]}>
                  {list.columns.map((col, ci) => {
                    const value = (row.cells || [])[ci] || ''
                    return (
                      <View key={ci} style={st.td}>
                        {col.type === 'image' && value ? (
                          <Image source={{ uri: value }} style={st.cellImg} contentFit="contain" transition={100} />
                        ) : (
                          <Text style={st.tdText}>{value}</Text>
                        )}
                      </View>
                    )
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      ))}
    </View>
  )
}

// ─── Relações ───────────────────────────────────────────────────────────────

const REL_STYLE = {
  ally: { bg: COLORS.tealTint, border: COLORS.teal, text: COLORS.tealDark },
  enemy: { bg: COLORS.redTint, border: COLORS.red, text: COLORS.red },
  affiliation: { bg: '#e8eef3', border: COLORS.navy, text: COLORS.navy },
  family: { bg: COLORS.goldTint, border: COLORS.gold, text: COLORS.charcoal },
}

export function RelationsList({ relations, index, onOpenArticle }) {
  const resolved = resolveRelations(relations, index)
  if (!resolved.length) return null
  const groups = RELATION_TYPES
    .map(type => ({ ...type, items: resolved.filter(r => (r.type || 'affiliation') === type.id) }))
    .filter(g => g.items.length)
  if (!groups.length) return null

  return (
    <View style={st.section}>
      <Text style={st.sectionTitle}>Relações</Text>
      {groups.map(group => (
        <View key={group.id} style={st.relGroup}>
          <Text style={st.relGroupLabel}>{group.label.toUpperCase()}</Text>
          <View style={st.chipsWrap}>
            {group.items.map((rel, i) => {
              const palette = REL_STYLE[group.id] || REL_STYLE.affiliation
              const label = rel.article?.title || rel.code
              const chipStyle = [st.relChip, { backgroundColor: palette.bg, borderColor: palette.border }]
              if (rel.article) {
                return (
                  <Pressable
                    key={`${rel.code}-${i}`}
                    onPress={() => onOpenArticle?.(rel.article.id)}
                    style={({ pressed }) => [...chipStyle, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Text style={[st.relChipText, { color: palette.text }]}>{label}</Text>
                  </Pressable>
                )
              }
              return (
                <View key={`${rel.code}-${i}`} style={[...chipStyle, { borderStyle: 'dashed', opacity: 0.7 }]}>
                  <Text style={[st.relChipText, { color: palette.text }]}>{label}</Text>
                </View>
              )
            })}
          </View>
        </View>
      ))}
    </View>
  )
}

// ─── Família ────────────────────────────────────────────────────────────────

function MemberChip({ item, highlight, onOpenArticle }) {
  const label = item.article?.title || item.code
  if (!item.article) {
    return (
      <View style={[st.member, { borderStyle: 'dashed', borderColor: COLORS.border }]}>
        <Text style={[st.memberText, { color: COLORS.muted }]}>{label}</Text>
      </View>
    )
  }
  return (
    <Pressable
      onPress={() => onOpenArticle?.(item.article.id)}
      style={({ pressed }) => [
        st.member,
        highlight
          ? { backgroundColor: COLORS.navy, borderColor: COLORS.navy }
          : { backgroundColor: COLORS.surface, borderColor: COLORS.border },
        pressed && { opacity: 0.7 },
      ]}
      accessibilityRole="button"
    >
      <Text style={[st.memberText, { color: highlight ? COLORS.white : COLORS.link }, highlight && { fontWeight: '700' }]}>
        {label}
      </Text>
    </Pressable>
  )
}

function FamilyRow({ label, items, articleId, onOpenArticle }) {
  if (!items?.length) return null
  return (
    <View style={{ alignItems: 'center', marginVertical: 5 }}>
      <Text style={st.familyLabel}>{label.toUpperCase()}</Text>
      <View style={[st.chipsWrap, { justifyContent: 'center' }]}>
        {items.map((item, i) => (
          <MemberChip key={`${item.code}-${i}`} item={item} highlight={item.article?.id === articleId} onOpenArticle={onOpenArticle} />
        ))}
      </View>
    </View>
  )
}

export function FamilyList({ family, index, articleId, onOpenArticle }) {
  const resolved = resolveFamily(family, index)
  if (!resolved.parents.length && !resolved.spouses.length && !resolved.children.length) return null
  return (
    <View style={st.section}>
      <Text style={st.sectionTitle}>Família</Text>
      <View style={st.familyBox}>
        <FamilyRow label="Pais" items={resolved.parents} articleId={articleId} onOpenArticle={onOpenArticle} />
        <FamilyRow label="Cônjuges" items={resolved.spouses} articleId={articleId} onOpenArticle={onOpenArticle} />
        <FamilyRow label="Filhos" items={resolved.children} articleId={articleId} onOpenArticle={onOpenArticle} />
      </View>
    </View>
  )
}

// ─── Linha do tempo do artigo ───────────────────────────────────────────────

export function ArticleTimeline({ events, index, onOpenArticle, onOpenFull }) {
  const sorted = [...(events || [])].sort((a, b) => {
    const ay = Number.isFinite(a?.year) ? a.year : Infinity
    const by = Number.isFinite(b?.year) ? b.year : Infinity
    return ay - by
  })
  if (!sorted.length) return null
  return (
    <View style={st.section}>
      <Text style={st.sectionTitle}>Linha do tempo</Text>
      <View style={{ marginLeft: 6 }}>
        {sorted.map((ev, i) => {
          const resolved = ev.code ? resolveWikiTarget(ev.code, index).article : null
          return (
            <View key={i} style={st.tlRow}>
              <View style={st.tlRail}>
                <View style={st.tlDot} />
                {i < sorted.length - 1 && <View style={st.tlLine} />}
              </View>
              <View style={st.tlBody}>
                <View style={st.tlHead}>
                  <Text style={st.tlYear}>{Number.isFinite(ev.year) ? ev.year : '—'}</Text>
                  {!!ev.era && <Text style={st.tlEra}>{ev.era.toUpperCase()}</Text>}
                  {!!ev.title && <Text style={st.tlTitle}>{ev.title}</Text>}
                </View>
                {!!ev.description && <Text style={st.tlDesc}>{ev.description}</Text>}
                {!!resolved && (
                  <Pressable onPress={() => onOpenArticle?.(resolved.id)} hitSlop={6} accessibilityRole="button">
                    <Text style={st.tlLink}>ver artigo →</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )
        })}
      </View>
      {!!onOpenFull && (
        <Pressable onPress={onOpenFull} hitSlop={8} accessibilityRole="button">
          <Text style={[st.tlLink, { marginTop: 4 }]}>Ver linha do tempo completa →</Text>
        </Pressable>
      )}
    </View>
  )
}

const st = StyleSheet.create({
  infobox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.infobox,
    overflow: 'hidden',
    marginBottom: 16,
  },
  infoTitle: {
    backgroundColor: COLORS.navy,
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14.5,
    textAlign: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  imgSingle: { width: '100%', height: 230, backgroundColor: COLORS.sidebar },
  imgRow: { flexDirection: 'row', gap: 3, padding: 3 },
  imgHalf: { flex: 1, height: 130, borderRadius: 4, backgroundColor: COLORS.sidebar },
  imgHalfSmall: { flex: 1, height: 92, borderRadius: 4, backgroundColor: COLORS.sidebar },
  imgWide: { width: '100%', height: 140, paddingHorizontal: 3, backgroundColor: COLORS.sidebar },
  audioRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 8, paddingVertical: 7,
    borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.sidebar,
  },
  audioText: { fontSize: 11, color: COLORS.muted, flex: 1 },
  infoSection: { backgroundColor: '#dbe7f2', paddingHorizontal: 8, paddingVertical: 5, borderTopWidth: 1, borderTopColor: COLORS.border },
  infoSectionText: { fontSize: 12.5, fontWeight: '700', color: COLORS.navy },
  infoRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: COLORS.border },
  infoLabel: {
    width: '40%', backgroundColor: COLORS.sidebar, paddingHorizontal: 8, paddingVertical: 5,
    fontSize: 11.5, fontWeight: '700', color: COLORS.charcoal, borderRightWidth: 1, borderRightColor: COLORS.border,
  },
  infoLabelSub: { fontWeight: '400', color: COLORS.muted },
  infoValue: { flex: 1, paddingHorizontal: 8, paddingVertical: 5, fontSize: 11.5, color: COLORS.text, lineHeight: 16 },

  listTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.charcoal, borderBottomWidth: 2, borderBottomColor: COLORS.navy, paddingBottom: 3, marginBottom: 6 },
  table: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, overflow: 'hidden' },
  tr: { flexDirection: 'row' },
  td: { minWidth: 104, maxWidth: 230, paddingHorizontal: 10, paddingVertical: 7, borderRightWidth: 1, borderRightColor: COLORS.borderSoft, justifyContent: 'center' },
  tdHeader: { borderRightColor: 'rgba(255,255,255,0.2)', backgroundColor: COLORS.navy },
  tdHeaderText: { color: COLORS.white, fontWeight: '700', fontSize: 12.5 },
  tdText: { fontSize: 12.5, color: COLORS.text },
  cellImg: { width: 56, height: 32 },

  section: { marginTop: 22 },
  sectionTitle: {
    fontSize: 16.5, fontWeight: '700', color: COLORS.charcoal,
    borderBottomWidth: 2, borderBottomColor: COLORS.teal, paddingBottom: 3, marginBottom: 10,
  },

  relGroup: { marginBottom: 10 },
  relGroupLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, color: COLORS.muted, marginBottom: 5 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  relChip: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: 9, paddingVertical: 4 },
  relChipText: { fontSize: 12, fontWeight: '600' },

  familyBox: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, backgroundColor: COLORS.infobox, paddingVertical: 10, paddingHorizontal: 8 },
  familyLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, color: COLORS.muted, marginBottom: 4 },
  member: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: 9, paddingVertical: 5 },
  memberText: { fontSize: 12 },

  tlRow: { flexDirection: 'row' },
  tlRail: { width: 16, alignItems: 'center' },
  tlDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.teal, marginTop: 4 },
  tlLine: { width: 2, flex: 1, backgroundColor: COLORS.border, marginVertical: 1 },
  tlBody: { flex: 1, paddingBottom: 14, paddingLeft: 4 },
  tlHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  tlYear: { fontSize: 12.5, fontWeight: '700', color: COLORS.teal },
  tlEra: { fontSize: 9.5, letterSpacing: 0.6, color: COLORS.muted },
  tlTitle: { fontSize: 14, fontWeight: '600', color: COLORS.charcoal },
  tlDesc: { fontSize: 12.5, color: COLORS.muted, marginTop: 2, lineHeight: 18 },
  tlLink: { fontSize: 12.5, color: COLORS.teal, fontWeight: '600', marginTop: 3 },
})
