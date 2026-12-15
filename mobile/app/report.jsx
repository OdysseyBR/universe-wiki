// ─── Relatar erro / sugerir edição (modal) ───────────────────────────────────
// Recebe ?article=<id>, confirma que o artigo está publicado e mostra o
// formulário (ReportForm). O envio é feito por REST com as regras do Firestore.
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useWikiData } from '../src/context/WikiDataContext.jsx'
import { fetchArticle } from '../src/lib/wiki.js'
import ReportForm from '../src/components/ReportForm.jsx'
import { EmptyState, Loading } from '../src/components/ui.jsx'
import { COLORS } from '../src/lib/theme.js'

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

export default function ReportScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const id = String(firstParam(params.article) || '')
  const { byId, loading, error } = useWikiData()

  const [remote, setRemote] = useState(null)
  const [checked, setChecked] = useState(false)

  const contextArticle = byId.get(id) || null

  useEffect(() => {
    setRemote(null)
    setChecked(false)
  }, [id])

  useEffect(() => {
    if (loading || contextArticle || checked || !id) return undefined
    let alive = true
    fetchArticle(id)
      .then(a => { if (alive) { setRemote(a); setChecked(true) } })
      .catch(() => { if (alive) { setRemote(null); setChecked(true) } })
    return () => { alive = false }
  }, [id, loading, contextArticle, checked])

  const article = contextArticle || remote
  const close = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  if (!id) {
    return (
      <>
        <Stack.Screen options={{ title: 'Relatar erro' }} />
        <View style={st.stateWrap}>
          <EmptyState
            icon="flag-outline"
            title="Nenhum artigo selecionado"
            message="Abra um artigo e toque em “Relatar erro” para enviar uma sugestão ou correção."
            actionLabel="Fechar"
            onAction={close}
          />
        </View>
      </>
    )
  }

  if (loading || (!article && !checked)) {
    return (
      <>
        <Stack.Screen options={{ title: 'Relatar erro' }} />
        <View style={st.stateWrap}><Loading label="Carregando artigo…" /></View>
      </>
    )
  }

  if (!article) {
    return (
      <>
        <Stack.Screen options={{ title: 'Relatar erro' }} />
        <View style={st.stateWrap}>
          <EmptyState
            icon="alert-circle-outline"
            title="Artigo indisponível"
            message={error || 'Este artigo não existe ou não está publicado, então não é possível relatar um erro sobre ele.'}
            actionLabel="Fechar"
            onAction={close}
          />
        </View>
      </>
    )
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Relatar erro / sugestão' }} />
      <ReportForm article={article} onClose={close} />
    </>
  )
}

const st = StyleSheet.create({
  stateWrap: { flex: 1, backgroundColor: COLORS.bg, padding: 20, justifyContent: 'center' },
})
