// ─── Formulário de relato de erro / sugestão de edição ───────────────────────
// Mesmas regras do site (shared/reports.js + firestore.rules): tipos, limites,
// isca anti-spam (honeypot), intervalo de 60s entre envios e validação antes de
// gravar. O relato é criado com status 'open' e createdAt do servidor.

import { useEffect, useState } from 'react'
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Ionicons } from '@expo/vector-icons'
import {
  REPORT_TYPES, REPORT_LIMITS, validateReportInput, reportCooldownRemaining,
} from '../../../shared/reports.js'
import { createReport } from '../lib/wiki.js'
import { STORAGE_KEYS } from '../lib/config.js'
import { COLORS, RADIUS } from '../lib/theme.js'
import { Chip } from './ui.jsx'

export default function ReportForm({ article, onClose }) {
  const [type, setType] = useState('factual')
  const [message, setMessage] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [contact, setContact] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  // Lê o horário do último envio salvo no aparelho.
  useEffect(() => {
    let alive = true
    AsyncStorage.getItem(STORAGE_KEYS.reportCooldown)
      .then(raw => { if (alive) setCooldown(reportCooldownRemaining(raw)) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  // Contagem regressiva enquanto o intervalo de 60s não termina.
  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setInterval(() => {
      setCooldown(prev => Math.max(0, prev - 1000))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit() {
    setError('')

    // Isca preenchida → robô. Finge sucesso e não grava nada.
    if (honeypot.trim()) { setDone(true); return }

    let last = ''
    try { last = (await AsyncStorage.getItem(STORAGE_KEYS.reportCooldown)) || '' } catch { last = '' }
    const remaining = reportCooldownRemaining(last)
    if (remaining > 0) {
      setCooldown(remaining)
      setError(`Você acabou de enviar um relato. Aguarde ${Math.ceil(remaining / 1000)}s para enviar outro.`)
      return
    }

    const result = validateReportInput({
      articleId: article.id,
      articleTitle: article.title || '',
      articleCode: article.code || '',
      type, message, suggestion, contact,
    })
    if (!result.ok) {
      setFieldErrors(result.errors)
      setError('Confira os campos destacados.')
      return
    }
    setFieldErrors({})
    setSending(true)
    try {
      await createReport(article, { type, message, suggestion, contact })
      try { await AsyncStorage.setItem(STORAGE_KEYS.reportCooldown, String(Date.now())) } catch { /* sem storage */ }
      setCooldown(reportCooldownRemaining(Date.now()))
      setDone(true)
    } catch (err) {
      if (err?.fields) setFieldErrors(err.fields)
      if (err?.status === 403) {
        setError('Não foi possível enviar o relato agora (envio indisponível). Tente novamente mais tarde.')
      } else if (err?.code === 'invalid-argument' && err?.fields) {
        setError(Object.values(err.fields)[0] || 'Confira os campos destacados.')
      } else {
        setError('Não foi possível enviar o relato. Verifique sua conexão e tente novamente.')
      }
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <View style={st.doneBox}>
        <Ionicons name="checkmark-circle" size={46} color={COLORS.teal} />
        <Text style={st.doneTitle}>Relato enviado!</Text>
        <Text style={st.doneMsg}>
          Obrigado por ajudar a melhorar a wiki. O administrador vai revisar o seu relato sobre “{article.title}”.
        </Text>
        <Pressable onPress={onClose} style={st.primaryBtn} accessibilityRole="button">
          <Text style={st.primaryBtnText}>Fechar</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}>
      <ScrollView
        style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={st.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={st.articleBox}>
          <Ionicons name="document-text-outline" size={16} color={COLORS.teal} />
          <Text style={st.articleText} numberOfLines={2}>
            Artigo: <Text style={{ fontWeight: '700', color: COLORS.charcoal }}>{article.title}</Text>
          </Text>
        </View>

        {cooldown > 0 && (
          <View style={st.noteWarn}>
            <Ionicons name="time-outline" size={14} color="#6b5800" />
            <Text style={st.noteWarnText}>Você poderá enviar outro relato em {Math.ceil(cooldown / 1000)}s.</Text>
          </View>
        )}

        <Text style={st.label}>Tipo de relato</Text>
        <View style={st.typesWrap}>
          {REPORT_TYPES.map(t => (
            <Chip
              key={t.id}
              label={t.label}
              active={type === t.id}
              onPress={() => setType(t.id)}
              tone="navy"
            />
          ))}
        </View>
        {!!fieldErrors.type && <Text style={st.fieldError}>{fieldErrors.type}</Text>}
        <Text style={st.hint}>{REPORT_TYPES.find(t => t.id === type)?.description}</Text>

        <Text style={st.label}>O que está errado? *</Text>
        <TextInput
          style={[st.input, st.multiline]}
          value={message}
          onChangeText={setMessage}
          multiline
          textAlignVertical="top"
          maxLength={REPORT_LIMITS.messageMax}
          placeholder="Descreva o erro ou o que pode ser melhorado neste artigo..."
          placeholderTextColor={COLORS.faint}
        />
        <View style={st.counterRow}>
          {fieldErrors.message
            ? <Text style={st.fieldError}>{fieldErrors.message}</Text>
            : <Text style={st.hint}>Mínimo de {REPORT_LIMITS.messageMin} caracteres.</Text>}
          <Text style={st.hint}>{message.length}/{REPORT_LIMITS.messageMax}</Text>
        </View>

        <Text style={st.label}>Sugestão de correção (opcional)</Text>
        <TextInput
          style={[st.input, st.multiline]}
          value={suggestion}
          onChangeText={setSuggestion}
          multiline
          textAlignVertical="top"
          maxLength={REPORT_LIMITS.suggestionMax}
          placeholder="Como deveria ser? Pode sugerir o texto corrigido..."
          placeholderTextColor={COLORS.faint}
        />
        {!!fieldErrors.suggestion && <Text style={st.fieldError}>{fieldErrors.suggestion}</Text>}

        <Text style={st.label}>Contato (opcional)</Text>
        <TextInput
          style={st.input}
          value={contact}
          onChangeText={setContact}
          maxLength={REPORT_LIMITS.contactMax}
          placeholder="E-mail ou outro meio, se quiser retorno"
          placeholderTextColor={COLORS.faint}
          autoCapitalize="none"
        />
        {!!fieldErrors.contact && <Text style={st.fieldError}>{fieldErrors.contact}</Text>}

        {/* Isca anti-spam invisível: um humano nunca preenche. */}
        <TextInput
          style={st.honeypot}
          value={honeypot}
          onChangeText={setHoneypot}
          autoComplete="off"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          pointerEvents="none"
        />

        {!!error && (
          <View style={st.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={COLORS.red} />
            <Text style={st.errorText}>{error}</Text>
          </View>
        )}

        <View style={st.actions}>
          <Pressable onPress={onClose} disabled={sending} style={[st.secondaryBtn, sending && { opacity: 0.5 }]} accessibilityRole="button">
            <Text style={st.secondaryBtnText}>Cancelar</Text>
          </Pressable>
          <Pressable
            onPress={handleSubmit}
            disabled={sending}
            style={({ pressed }) => [st.primaryBtn, { flex: 1 }, (pressed || sending) && { opacity: 0.8 }]}
            accessibilityRole="button"
          >
            {sending
              ? <ActivityIndicator size="small" color={COLORS.white} />
              : <Ionicons name="send" size={15} color={COLORS.white} />}
            <Text style={st.primaryBtnText}>{sending ? 'Enviando…' : 'Enviar relato'}</Text>
          </Pressable>
        </View>
        <Text style={st.footerHint}>
          O relato é enviado ao administrador da wiki e não aparece publicamente.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const st = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40 },
  articleBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.md, padding: 12, marginBottom: 14,
  },
  articleText: { flex: 1, fontSize: 13, color: COLORS.muted },
  noteWarn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.goldTint, borderColor: '#ead98a', borderWidth: 1,
    borderRadius: RADIUS.sm, padding: 9, marginBottom: 12,
  },
  noteWarnText: { flex: 1, fontSize: 12, color: '#6b5800' },
  label: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.7, color: COLORS.muted, marginBottom: 6, marginTop: 12, textTransform: 'uppercase' },
  typesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  hint: { fontSize: 11.5, color: COLORS.faint, marginTop: 4, flexShrink: 1 },
  input: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 14, color: COLORS.text,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  counterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  fieldError: { fontSize: 11.5, color: COLORS.red, marginTop: 4, flexShrink: 1 },
  honeypot: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -9999 },
  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 7,
    backgroundColor: COLORS.redTint, borderWidth: 1, borderColor: '#f0b8b2',
    borderRadius: RADIUS.sm, padding: 10, marginTop: 14,
  },
  errorText: { flex: 1, fontSize: 12.5, color: COLORS.red, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: COLORS.navy, borderRadius: RADIUS.sm, paddingVertical: 12, paddingHorizontal: 18,
    alignSelf: 'center',
  },
  primaryBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center',
  },
  secondaryBtnText: { color: COLORS.muted, fontWeight: '600', fontSize: 14 },
  doneBox: {
    margin: 16, padding: 26, alignItems: 'center', gap: 8,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.borderSoft,
  },
  doneTitle: { fontSize: 17, fontWeight: '700', color: COLORS.charcoal },
  doneMsg: { fontSize: 13.5, color: COLORS.muted, textAlign: 'center', lineHeight: 20, marginBottom: 10 },
  footerHint: { fontSize: 11.5, color: COLORS.faint, textAlign: 'center', marginTop: 14 },
})
