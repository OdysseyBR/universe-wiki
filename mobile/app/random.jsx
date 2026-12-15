// ─── Artigo aleatório: sorteia uma página publicada e abre ───────────────────
import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useWikiData } from '../src/context/WikiDataContext.jsx'
import { EmptyState, Loading } from '../src/components/ui.jsx'
import { COLORS } from '../src/lib/theme.js'

export default function RandomScreen() {
  const router = useRouter()
  const { articles, loading, error } = useWikiData()
  const startedRef = useRef(false)

  useEffect(() => {
    if (loading || startedRef.current || !articles.length) return undefined
    startedRef.current = true
    const pick = articles[Math.floor(Math.random() * articles.length)]
    // Pequeno atraso para o botão "Sortear" dar feedback visual antes de trocar de tela.
    const timer = setTimeout(() => {
      router.replace(`/article/${pick.id}`)
    }, 350)
    return () => clearTimeout(timer)
  }, [loading, articles, router])

  return (
    <View style={st.wrap}>
      {loading || (articles.length > 0 && !error) ? (
        <Loading label="Sorteando um artigo…" />
      ) : (
        <EmptyState
          icon="shuffle-outline"
          title="Nada para sortear"
          message="Ainda não há artigos publicados carregados no aparelho."
          actionLabel="Ir para o início"
          onAction={() => router.replace('/')}
        />
      )}
    </View>
  )
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.bg, padding: 20, justifyContent: 'center' },
})
