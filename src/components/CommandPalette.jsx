import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, FileText, CornerDownLeft, Command } from 'lucide-react'
import { getPublishedArticles, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { CategoryIcon } from '../lib/categoryIcons'
import { searchWikiArticles, normalizeText } from '../../shared/search'

const ACTIONS = [
  { label: 'Página principal', to: '/' },
  { label: 'Buscar no wiki', to: '/search' },
  { label: 'Perguntar à IA', to: '/ask' },
  { label: 'Atlas de Valenmor', to: '/atlas' },
  { label: 'Artigo aleatório', to: '/special/random' },
  { label: 'Todas as páginas', to: '/special/all' },
  { label: 'Mudanças recentes', to: '/special/recent' },
  { label: 'Linha do tempo', to: '/timeline' },
  { label: 'Mapas', to: '/maps' },
  { label: 'Glossário', to: '/glossary' },
  { label: 'Sobre a Wiki', to: '/about' },
  { label: 'Ferramentas especiais', to: '/special' },
]

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [articles, setArticles] = useState([])
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    setQ('')
    setActive(0)
    const t = setTimeout(() => inputRef.current?.focus(), 0)
    let alive = true
    getPublishedArticles()
      .then(list => { if (alive) setArticles(list) })
      .catch(() => {})
    return () => { alive = false; clearTimeout(t) }
  }, [open])

  const results = useMemo(() => {
    const term = q.trim()
    const folded = normalizeText(term)
    const actions = ACTIONS
      .filter(a => !folded || normalizeText(a.label).includes(folded))
      .map(a => ({ kind: 'action', key: `action-${a.to}`, ...a }))

    // Mesmo ranking da busca do site (acentos, prefixo, erro de digitação…).
    const arts = term
      ? searchWikiArticles(articles, term, { limit: 20 }).results
          .map(r => ({ kind: 'article', key: `article-${r.article.id}`, article: r.article }))
      : articles.slice(0, 8)
          .map(a => ({ kind: 'article', key: `article-${a.id}`, article: a }))

    return [...actions, ...arts]
  }, [q, articles])

  useEffect(() => { setActive(0) }, [q])

  useEffect(() => {
    if (!open) return undefined
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  function go(item) {
    if (!item) return
    onClose()
    if (item.kind === 'article') navigate(`/article/${item.article.id}`)
    else navigate(item.to)
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(i => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[active])
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-[12vh] px-4 print:hidden"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-wiki-surface border border-wiki-border rounded-lg shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-wiki-border">
          <Search size={16} className="text-wiki-text-muted flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar artigos ou ir para uma página..."
            className="flex-1 bg-transparent outline-none text-sm text-wiki-text placeholder-wiki-silver"
          />
          <kbd className="text-[10px] font-mono text-wiki-text-muted border border-wiki-border px-1.5 py-0.5 rounded">Esc</kbd>
        </div>

        <div className="max-h-96 overflow-y-auto py-1">
          {results.length === 0 && (
            <p className="px-4 py-6 text-sm text-wiki-text-muted italic text-center">
              Nenhum resultado para “{q}”.
            </p>
          )}
          {results.map((item, i) => {
            const isActive = i === active
            if (item.kind === 'article') {
              const a = item.article
              return (
                <div
                  key={item.key}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(item)}
                  className={`command-item ${isActive ? 'command-item-active' : 'text-wiki-text hover:bg-wiki-bg-sidebar'}`}
                >
                  <CategoryIcon name={CATEGORY_ICONS[a.category] || 'scroll'} size={14} className="flex-shrink-0 text-wiki-text-muted" />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-wiki-charcoal font-medium">{a.title}</div>
                    <div className="text-[11px] text-wiki-text-muted truncate">
                      {CATEGORY_LABELS[a.category] || a.category}
                      {a.summary ? ` — ${a.summary}` : ''}
                    </div>
                  </div>
                  {a.code && <span className="text-[10px] font-mono text-wiki-text-muted flex-shrink-0">{a.code}</span>}
                </div>
              )
            }
            return (
              <div
                key={item.key}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(item)}
                className={`command-item ${isActive ? 'command-item-active' : 'text-wiki-text hover:bg-wiki-bg-sidebar'}`}
              >
                <FileText size={14} className="flex-shrink-0 text-wiki-text-muted" />
                <span className="flex-1">{item.label}</span>
                {isActive && <CornerDownLeft size={12} className="text-wiki-text-muted" />}
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2 border-t border-wiki-border bg-wiki-bg-sidebar text-[11px] text-wiki-text-muted">
          <span className="flex items-center gap-1"><Command size={11} /> K para abrir em qualquer página</span>
          <span>↑ ↓ navegar · Enter abrir · Esc fechar</span>
        </div>
      </div>
    </div>
  )
}
