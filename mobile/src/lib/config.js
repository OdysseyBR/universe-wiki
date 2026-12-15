// ─── Configuração do app (pública) ───────────────────────────────────────────
// Tudo que entra aqui vai para o bundle do celular. NUNCA colocar chaves
// secretas (GROQ_API_KEY fica só no servidor/Vercel; o app chama /api/ask).
// Variáveis EXPO_PUBLIC_* precisam ser acessadas com ponto (process.env.X)
// para o Expo substituir os valores em tempo de build.

import { SITE_URL } from '../../../shared/site.js'

// URL do site/API (assistente de IA). Padrão: o site oficial.
export const WIKI_URL = String(process.env.EXPO_PUBLIC_WIKI_URL || SITE_URL).replace(/\/+$/, '')

// Configuração pública do Firebase (projeto universe-wiki). A API key do
// Firebase é pública (vai no bundle do site também); as regras do Firestore é
// que protegem os dados (leitura pública de artigos publicados, criação de
// relatos com validação estrita).
export const FIREBASE = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyCE6fEmladFgPXAT2gWvMSQWF0obyRks_Y',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'universe-wiki.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'universe-wiki',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'universe-wiki.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
}

export const APP_VERSION = '1.0.0'

// Tempo de vida do cache local (AsyncStorage) antes de buscar de novo.
export const CACHE_TTL = {
  articles: 5 * 60_000,
  article: 5 * 60_000,
  taxonomy: 30 * 60_000,
  maps: 10 * 60_000,
}

// Chaves de armazenamento local.
export const STORAGE_KEYS = {
  askHistory: 'vaha_mobile_ask_v1',
  recentSearches: 'vaha_mobile_recent_searches_v1',
  reportCooldown: 'vaha_mobile_report_cooldown',
}
