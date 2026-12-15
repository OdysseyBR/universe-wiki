// ─── Layout raiz do app (Expo Router) ────────────────────────────────────────
// Provider dos dados da wiki + pilha de navegação com cabeçalho azul-marinho.

import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { WikiDataProvider } from '../src/context/WikiDataContext.jsx'
import { COLORS } from '../src/lib/theme.js'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: COLORS.navy }}>
      <SafeAreaProvider>
        <WikiDataProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: COLORS.navy },
              headerTintColor: COLORS.white,
              headerTitleStyle: { fontWeight: '700', fontSize: 17 },
              headerBackTitle: 'Voltar',
              contentStyle: { backgroundColor: COLORS.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="article/[id]" options={{ title: 'Artigo' }} />
            <Stack.Screen name="category/[cat]" options={{ title: 'Categoria' }} />
            <Stack.Screen name="timeline" options={{ title: 'Linha do tempo' }} />
            <Stack.Screen name="maps/index" options={{ title: 'Mapas' }} />
            <Stack.Screen name="maps/[id]" options={{ title: 'Mapa' }} />
            <Stack.Screen name="glossary" options={{ title: 'Glossário' }} />
            <Stack.Screen name="all" options={{ title: 'Todas as páginas' }} />
            <Stack.Screen name="recent" options={{ title: 'Mudanças recentes' }} />
            <Stack.Screen name="random" options={{ title: 'Artigo aleatório' }} />
            <Stack.Screen name="about" options={{ title: 'Sobre a Wiki' }} />
            <Stack.Screen name="report" options={{ title: 'Relatar erro', presentation: 'modal' }} />
            <Stack.Screen name="+not-found" options={{ title: 'Não encontrado' }} />
          </Stack>
        </WikiDataProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
