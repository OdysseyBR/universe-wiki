// ─── Abas principais do app: Início · Buscar · Perguntar · Mais ──────────────

import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { COLORS } from '../../src/lib/theme.js'

function tabIcon(focusedName, outlineName) {
  return function TabIcon({ color, size, focused }) {
    return <Ionicons name={focused ? focusedName : outlineName} size={size} color={color} />
  }
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.navy },
        headerTintColor: COLORS.white,
        headerTitleStyle: { fontWeight: '700', fontSize: 17 },
        tabBarActiveTintColor: COLORS.navy,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: { backgroundColor: COLORS.surface, borderTopColor: COLORS.borderSoft },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        sceneStyle: { backgroundColor: COLORS.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          headerTitle: 'Vaha Wiki',
          tabBarIcon: tabIcon('home', 'home-outline'),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Buscar',
          tabBarIcon: tabIcon('search', 'search-outline'),
        }}
      />
      <Tabs.Screen
        name="ask"
        options={{
          title: 'Perguntar',
          headerTitle: 'Perguntar à Vaha',
          tabBarIcon: tabIcon('sparkles', 'sparkles-outline'),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'Mais',
          headerTitle: 'Explorar',
          tabBarIcon: tabIcon('grid', 'grid-outline'),
        }}
      />
    </Tabs>
  )
}
