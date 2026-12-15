// ─── Tema do app (mesma paleta do site) ──────────────────────────────────────
// Azul-marinho (cabeçalhos), verde-água (destaques), dourado (realces) e
// superfícies claras de "papel" — a identidade visual da Vaha Wiki.

import { Platform } from 'react-native'

export const COLORS = {
  navy: '#284b63',
  navyDark: '#1a3347',
  navyLight: '#3a6a8a',
  teal: '#3c6e71',
  tealDark: '#2a4f51',
  tealLight: '#4d8a8d',
  tealTint: '#e8f1f1',
  red: '#d02b1c',
  redTint: '#fdecea',
  gold: '#d4b60e',
  goldTint: '#fbf5d9',
  charcoal: '#353535',
  text: '#202122',
  muted: '#54595d',
  faint: '#7a8086',
  link: '#284b63',
  bg: '#f8f9fa',
  surface: '#ffffff',
  sidebar: '#f3f4f6',
  infobox: '#eaf1f8',
  border: '#c8ccd1',
  borderSoft: '#e3e6e9',
  silver: '#d9d9d9',
  white: '#ffffff',
  overlay: 'rgba(15, 25, 35, 0.45)',
}

export const FONT = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
}

export const RADIUS = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
}

export const SHADOW = {
  shadowColor: '#0b1a26',
  shadowOpacity: 0.08,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
}

export const MAX_WIDTH = 720
