/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Linux Libertine"', '"Georgia"', 'serif'],
        body: ['"Linux Libertine"', '"Georgia"', 'serif'],
        sans: ['"Noto Sans"', '"IBM Plex Sans"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace'],
      },
      colors: {
        // Todas as cores da wiki vêm de variáveis CSS (ver src/index.css) para
        // que o modo escuro troque a paleta inteira sem duplicar classes.
        wiki: {
          charcoal:     'rgb(var(--wiki-charcoal) / <alpha-value>)',
          navy:         'rgb(var(--wiki-navy) / <alpha-value>)',
          teal:         'rgb(var(--wiki-teal) / <alpha-value>)',
          red:          'rgb(var(--wiki-red) / <alpha-value>)',
          gold:         'rgb(var(--wiki-gold) / <alpha-value>)',
          silver:       'rgb(var(--wiki-silver) / <alpha-value>)',
          white:        'rgb(var(--wiki-white) / <alpha-value>)',
          surface:      'rgb(var(--wiki-surface) / <alpha-value>)',
          // Derivados
          'navy-light':  'rgb(var(--wiki-navy-light) / <alpha-value>)',
          'navy-dark':   'rgb(var(--wiki-navy-dark) / <alpha-value>)',
          'teal-light':  'rgb(var(--wiki-teal-light) / <alpha-value>)',
          'teal-dark':   'rgb(var(--wiki-teal-dark) / <alpha-value>)',
          'bg-main':     'rgb(var(--wiki-bg-main) / <alpha-value>)',
          'bg-sidebar':  'rgb(var(--wiki-bg-sidebar) / <alpha-value>)',
          'bg-infobox':  'rgb(var(--wiki-bg-infobox) / <alpha-value>)',
          'border':      'rgb(var(--wiki-border) / <alpha-value>)',
          'border-dark': 'rgb(var(--wiki-border-dark) / <alpha-value>)',
          'text':        'rgb(var(--wiki-text) / <alpha-value>)',
          'text-muted':  'rgb(var(--wiki-text-muted) / <alpha-value>)',
          'link':        'rgb(var(--wiki-link) / <alpha-value>)',
          'link-hover':  'rgb(var(--wiki-link-hover) / <alpha-value>)',
          'link-new':    'rgb(var(--wiki-link-new) / <alpha-value>)',
        }
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-in-out',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
      }
    }
  },
  plugins: []
}
