// ─── Componentes básicos da interface (React Native) ─────────────────────────
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { COLORS, RADIUS, SPACING } from '../lib/theme.js'

const CHIP_TONES = {
  default: { bg: COLORS.surface, border: COLORS.border, text: COLORS.link, activeBg: COLORS.navy },
  teal: { bg: COLORS.tealTint, border: COLORS.teal, text: COLORS.tealDark, activeBg: COLORS.teal },
  navy: { bg: '#e8eef3', border: COLORS.navy, text: COLORS.navy, activeBg: COLORS.navy },
  gold: { bg: COLORS.goldTint, border: COLORS.gold, text: COLORS.charcoal, activeBg: COLORS.gold },
  danger: { bg: COLORS.redTint, border: COLORS.red, text: COLORS.red, activeBg: COLORS.red },
}

// Pílula selecionável (filtros, tags, universos, eras…).
export function Chip({ label, active = false, onPress, icon, count, tone = 'default', style }) {
  const t = CHIP_TONES[tone] || CHIP_TONES.default
  const fg = active ? (tone === 'gold' ? COLORS.charcoal : COLORS.white) : t.text
  const bg = active ? t.activeBg : t.bg
  const border = active ? t.activeBg : t.border
  const body = (
    <>
      {!!icon && <Ionicons name={icon} size={13} color={fg} />}
      <Text style={[st.chipText, { color: fg }]} numberOfLines={1}>{label}</Text>
      {count != null && (
        <View style={[st.chipCount, { backgroundColor: active ? 'rgba(255,255,255,0.22)' : COLORS.sidebar }]}>
          <Text style={[st.chipCountText, { color: active ? fg : COLORS.muted }]}>{count}</Text>
        </View>
      )}
    </>
  )
  if (!onPress) {
    return <View style={[st.chip, { backgroundColor: bg, borderColor: border }, style]}>{body}</View>
  }
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [st.chip, { backgroundColor: bg, borderColor: border, opacity: pressed ? 0.72 : 1 }, style]}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
    >
      {body}
    </Pressable>
  )
}

export function SectionTitle({ title, icon, actionLabel, onAction, style }) {
  return (
    <View style={[st.sectionRow, style]}>
      <View style={st.sectionLeft}>
        {!!icon && <Ionicons name={icon} size={17} color={COLORS.navy} />}
        <Text style={st.sectionTitle}>{title}</Text>
      </View>
      {!!actionLabel && !!onAction && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={st.sectionAction}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  )
}

export function EmptyState({ icon = 'book-outline', title, message, actionLabel, onAction }) {
  return (
    <View style={st.empty}>
      <Ionicons name={icon} size={34} color={COLORS.teal} />
      {!!title && <Text style={st.emptyTitle}>{title}</Text>}
      {!!message && <Text style={st.emptyMsg}>{message}</Text>}
      {!!actionLabel && !!onAction && (
        <Pressable onPress={onAction} style={({ pressed }) => [st.emptyBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Text style={st.emptyBtnText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  )
}

export function Loading({ label = 'Carregando…' }) {
  return (
    <View style={st.loading}>
      <ActivityIndicator color={COLORS.teal} size="small" />
      <Text style={st.loadingText}>{label}</Text>
    </View>
  )
}

export function SkeletonList({ count = 4 }) {
  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={st.skeleton}>
          <View style={[st.skelLine, { width: '32%', height: 9 }]} />
          <View style={[st.skelLine, { width: '78%', height: 15, marginTop: 8 }]} />
          <View style={[st.skelLine, { width: '94%', height: 10, marginTop: 8 }]} />
          <View style={[st.skelLine, { width: '60%', height: 10, marginTop: 5 }]} />
        </View>
      ))}
    </View>
  )
}

export function SearchBar({ value, onChangeText, placeholder, onSubmit, autoFocus = false, onClear, style }) {
  return (
    <View style={[st.searchWrap, style]}>
      <Ionicons name="search" size={18} color={COLORS.muted} />
      <TextInput
        style={st.searchInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.faint}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={placeholder || 'Buscar'}
      />
      {!!value && (
        <Pressable onPress={onClear || (() => onChangeText?.(''))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Limpar busca">
          <Ionicons name="close-circle" size={18} color={COLORS.muted} />
        </Pressable>
      )}
    </View>
  )
}

export function StaleBanner({ stale, error, onRetry }) {
  if (!stale && !error) return null
  const isError = !!error
  return (
    <View style={[st.banner, isError ? st.bannerError : st.bannerWarn]}>
      <Ionicons name={isError ? 'cloud-offline-outline' : 'time-outline'} size={16} color={isError ? COLORS.red : '#7a6400'} />
      <Text style={[st.bannerText, { color: isError ? COLORS.red : '#6b5800' }]}>
        {isError ? error : 'Sem conexão — mostrando os dados salvos no aparelho.'}
      </Text>
      {!!onRetry && (
        <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
          <Text style={[st.bannerAction, { color: isError ? COLORS.red : '#6b5800' }]}>Tentar de novo</Text>
        </Pressable>
      )}
    </View>
  )
}

export function Card({ children, style, onPress, accessibilityLabel }) {
  if (!onPress) return <View style={[st.card, style]}>{children}</View>
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [st.card, pressed && { backgroundColor: COLORS.sidebar }, style]}
    >
      {children}
    </Pressable>
  )
}

export const st = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    maxWidth: 260,
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  chipCount: { borderRadius: RADIUS.pill, paddingHorizontal: 5, paddingVertical: 0.5, minWidth: 18, alignItems: 'center' },
  chipCountText: { fontSize: 10.5, fontWeight: '700' },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.sm },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  sectionTitle: { fontSize: 16.5, fontWeight: '700', color: COLORS.charcoal, borderBottomWidth: 2, borderBottomColor: COLORS.teal, paddingBottom: 3 },
  sectionAction: { fontSize: 12.5, fontWeight: '600', color: COLORS.teal },

  empty: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 18,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: COLORS.charcoal, textAlign: 'center' },
  emptyMsg: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 8, backgroundColor: COLORS.navy, borderRadius: RADIUS.sm, paddingHorizontal: 14, paddingVertical: 8 },
  emptyBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },

  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 28 },
  loadingText: { fontSize: 13, color: COLORS.muted },

  skeleton: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    padding: 14,
  },
  skelLine: { backgroundColor: '#e6e9ec', borderRadius: 5 },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: COLORS.text },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, marginBottom: SPACING.md },
  bannerError: { backgroundColor: COLORS.redTint, borderColor: '#f0b8b2' },
  bannerWarn: { backgroundColor: COLORS.goldTint, borderColor: '#ead98a' },
  bannerText: { flex: 1, fontSize: 12, lineHeight: 17 },
  bannerAction: { fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },

  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md,
    padding: 14,
  },
})
