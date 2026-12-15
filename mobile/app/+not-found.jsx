// ─── Rota não encontrada ─────────────────────────────────────────────────────
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { EmptyState } from '../src/components/ui.jsx'
import { COLORS } from '../src/lib/theme.js'

export default function NotFoundScreen() {
  const router = useRouter()
  return (
    <View style={st.wrap}>
      <EmptyState
        icon="compass-outline"
        title="Página não encontrada"
        message="O endereço aberto não existe no app."
        actionLabel="Ir para o início"
        onAction={() => router.replace('/')}
      />
    </View>
  )
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.bg, padding: 20, justifyContent: 'center' },
})
