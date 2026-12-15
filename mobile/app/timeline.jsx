// ─── Linha do tempo: eventos de todos os artigos publicados, em ordem ────────
import { useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../src/context/WikiDataContext.jsx'
import { Chip, EmptyState, SearchBar, StaleBanner, SkeletonList } from '../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../src/lib/theme.js'

function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export default function TimelineScreen() {
  const router = useRouter()
  const {
    articles, universes, universeLabel, loading, refreshing, stale, error, refresh,
  } = useWikiData()
  const [q, setQ] = useState('')
  const [universe, setUniverse] = useState('')
  const [era, setEra] = useState('')

  // Junta os eventos de todos os artigos publicados e ordena cronologicamente.
  const events = useMemo(() => {
    const out = []
    for (const a of articles) {
      if (!Array.isArray(a.timeline)) continue
      for (const ev of a.timeline) {
        if (!ev || (!ev.title && !ev.description)) continue
        out.push({
          ...ev,
          year: Number.isFinite(ev.year) ? ev.year : null,
          article: a,
        })
      }
    }
    return out.sort((x, y) => {
      const xy = x.year == null ? Infinity : x.year
      const yy = y.year == null ? Infinity : y.year
      if (xy !== yy) return xy - yy
      return String(x.era || '').localeCompare(String(y.era || ''), 'pt-BR')
    })
  }, [articles])

  const eras = useMemo(() => {
    const set = new Set()
    for (const ev of events) if (ev.era) set.add(ev.era)
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [events])

  const universesInUse = useMemo(() => {
    const counts = new Map()
    for (const ev of events) {
      const id = ev.article.universe || 'geral'
      counts.set(id, (counts.get(id) || 0) + 1)
    }
    return universes
      .filter(u => counts.get(u.id))
      .map(u => ({ ...u, count: counts.get(u.id) }))
  }, [events, universes])

  const filtered = useMemo(() => {
    const term = normalize(q.trim())
    return events.filter(ev => {
      if (universe && (ev.article.universe || 'geral') !== universe) return false
      if (era && ev.era !== era) return false
      if (!term) return true
      return normalize(ev.title).includes(term) ||
        normalize(ev.description).includes(term) ||
        normalize(ev.article.title).includes(term) ||
        String(ev.year ?? '').includes(term)
    })
  }, [events, q, universe, era])

  const hasFilters = Boolean(q.trim() || universe || era)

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

        <Text style={st.intro}>
          Todos os eventos cadastrados nos artigos publicados, do mais antigo ao mais recente.
          Cada evento pertence ao artigo em que foi registrado.
        </Text>

        <SearchBar
          value={q}
          onChangeText={setQ}
          placeholder="Filtrar por evento, ano ou artigo…"
          onClear={() => setQ('')}
        />

        {universesInUse.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filterRow}>
            <Chip label="Todos os universos" active={!universe} onPress={() => setUniverse('')} icon="globe-outline" />
            {universesInUse.map(u => (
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

        {eras.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filterRow}>
            <Chip label="Todas as eras" active={!era} onPress={() => setEra('')} icon="hourglass-outline" />
            {eras.map(e => (
              <Chip
                key={e}
                label={e}
                tone="gold"
                active={era === e}
                onPress={() => setEra(era === e ? '' : e)}
              />
            ))}
          </ScrollView>
        )}

        {loading ? (
          <SkeletonList count={5} />
        ) : events.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="Nenhum evento na linha do tempo ainda"
            message="Os eventos são cadastrados no editor de cada artigo (ano, era, título, descrição e menção a outro artigo)."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="funnel-outline"
            title="Nenhum evento corresponde aos filtros"
            message="Tente outra palavra ou remova um dos filtros."
            actionLabel="Limpar filtros"
            onAction={() => { setQ(''); setUniverse(''); setEra('') }}
          />
        ) : (
          <>
            <Text style={st.count}>
              {filtered.length} {filtered.length === 1 ? 'evento' : 'eventos'}
              {filtered.length !== events.length ? ` de ${events.length}` : ''}
              {filtered.some(e => e.year == null) ? ' · eventos sem ano aparecem no final' : ''}
            </Text>

            <View style={st.list}>
              {filtered.map((ev, i) => (
                <View key={`${ev.article.id}-${i}`} style={st.row}>
                  <View style={st.rail}>
                    <View style={st.dot} />
                    {i < filtered.length - 1 && <View style={st.line} />}
                  </View>
                  <View style={st.body}>
                    <View style={st.head}>
                      <View style={st.yearBadge}>
                        <Text style={st.year}>{ev.year == null ? '—' : ev.year}</Text>
                      </View>
                      {!!ev.era && <Text style={st.era}>{ev.era.toUpperCase()}</Text>}
                    </View>
                    {!!ev.title && <Text style={st.title}>{ev.title}</Text>}
                    {!!ev.description && <Text style={st.desc}>{ev.description}</Text>}
                    <View style={st.footerRow}>
                      <Pressable
                        onPress={() => router.push(`/article/${ev.article.id}`)}
                        style={({ pressed }) => [st.articleChip, pressed && { opacity: 0.7 }]}
                        accessibilityRole="button"
                      >
                        <Ionicons name="document-text-outline" size={11} color={COLORS.link} />
                        <Text style={st.articleChipText} numberOfLines={1}>{ev.article.title}</Text>
                      </Pressable>
                      {ev.code && (
                        <View style={st.codeChip}>
                          <Text style={st.codeText}>[[{ev.code}]]</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              ))}
            </View>

            {hasFilters && (
              <Pressable onPress={() => { setQ(''); setUniverse(''); setEra('') }} style={st.clearBtn} accessibilityRole="button">
                <Text style={st.clearText}>Limpar filtros</Text>
              </Pressable>
            )}
          </>
        )}
      </View>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  scroll: { paddingBottom: 36 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  intro: { fontSize: 13, color: COLORS.muted, lineHeight: 19, marginBottom: 12 },
  filterRow: { gap: 7, paddingTop: 10, paddingRight: 8 },
  count: { fontSize: 12, color: COLORS.muted, fontWeight: '600', marginTop: 12, marginBottom: 10 },
  list: { marginLeft: 2 },
  row: { flexDirection: 'row' },
  rail: { width: 18, alignItems: 'center' },
  dot: { width: 11, height: 11, borderRadius: 5.5, backgroundColor: COLORS.teal, marginTop: 5, borderWidth: 2, borderColor: COLORS.bg },
  line: { width: 2, flex: 1, backgroundColor: COLORS.border, marginVertical: 1 },
  body: {
    flex: 1, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, padding: 12, marginBottom: 12, marginLeft: 4,
  },
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, marginBottom: 5 },
  yearBadge: { backgroundColor: COLORS.tealTint, borderRadius: RADIUS.sm, paddingHorizontal: 7, paddingVertical: 2 },
  year: { fontSize: 12, fontWeight: '800', color: COLORS.tealDark },
  era: { fontSize: 10, fontWeight: '700', letterSpacing: 0.7, color: COLORS.muted },
  title: { fontSize: 14.5, fontWeight: '700', color: COLORS.charcoal, lineHeight: 20 },
  desc: { fontSize: 13, color: COLORS.muted, lineHeight: 19, marginTop: 3 },
  footerRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  articleChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1,
    backgroundColor: COLORS.sidebar, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.sm, paddingHorizontal: 7, paddingVertical: 3, maxWidth: '80%',
  },
  articleChipText: { fontSize: 11.5, color: COLORS.link, fontWeight: '600', flexShrink: 1 },
  codeChip: { backgroundColor: COLORS.sidebar, borderRadius: RADIUS.sm, paddingHorizontal: 5, paddingVertical: 2 },
  codeText: { fontSize: 10.5, color: COLORS.faint, fontFamily: 'monospace' },
  clearBtn: {
    alignSelf: 'center', marginTop: 6, paddingHorizontal: 14, paddingVertical: 8,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm,
  },
  clearText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
})
