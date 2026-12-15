import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import { searchWikiArticles } from '../../shared/search'

export function articleRefValue(a) {
  return a?.code || a?.title || ''
}

function findArticle(articles, value) {
  if (!value) return null
  const v = String(value).toLowerCase()
  return articles.find(a =>
    (a.code || '').toLowerCase() === v || (a.title || '').toLowerCase() === v
  ) || null
}

export function articleRefLabel(articles, value) {
  const a = findArticle(articles, value)
  return a?.title || value || ''
}

// ─── Seletor único de artigo (devolve o código do artigo, ou o título se o
// artigo ainda não tiver código) ────────────────────────────────────────────
export default function ArticlePicker({
  articles = [], value = '', onChange, placeholder = 'Escolher artigo...',
  excludeIds = [], allowClear = true,
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const boxRef = useRef(null)

  useEffect(() => {
    function onDocDown(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocDown)
    return () => document.removeEventListener('mousedown', onDocDown)
  }, [])

  const selected = findArticle(articles, value)
  const exclude = useMemo(() => new Set(excludeIds), [excludeIds])

  const list = useMemo(() => {
    const term = q.trim()
    const available = articles.filter(a => !exclude.has(a.id) && articleRefValue(a))
    if (!term) return available.slice(0, 80)
    // Mesmo ranking da busca do site (acentos, prefixo, erro de digitação…).
    return searchWikiArticles(available, term, { includeDrafts: true, limit: 80 })
      .results.map(r => r.article)
  }, [articles, q, exclude])

  function pick(a) {
    onChange(articleRefValue(a))
    setOpen(false)
    setQ('')
  }

  return (
    <div ref={boxRef} className="relative flex-1 min-w-0">
      <div className="flex items-stretch border border-wiki-border bg-wiki-surface">
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          className="flex-1 min-w-0 text-left px-2 py-1 text-xs text-wiki-text flex items-center gap-1"
        >
          <span className={`flex-1 truncate ${selected || value ? 'text-wiki-charcoal' : 'text-wiki-text-muted'}`}>
            {selected ? selected.title : (value || placeholder)}
          </span>
          <ChevronDown size={12} className="text-wiki-text-muted flex-shrink-0" />
        </button>
        {allowClear && (value || selected) && (
          <button type="button" onClick={() => onChange('')}
            className="px-1.5 text-wiki-text-muted hover:text-wiki-red border-l border-wiki-border"
            title="Limpar">
            <X size={11} />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-30 left-0 right-0 top-full mt-1 min-w-56 bg-wiki-surface border border-wiki-border shadow-lg rounded">
          <div className="flex items-center gap-1 px-2 py-1.5 border-b border-wiki-border">
            <Search size={12} className="text-wiki-text-muted flex-shrink-0" />
            <input
              type="text"
              autoFocus
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Buscar artigo ou código..."
              className="flex-1 text-xs bg-transparent outline-none text-wiki-text placeholder-wiki-silver"
            />
          </div>
          <div className="max-h-56 overflow-y-auto">
            {list.map(a => (
              <button
                key={a.id}
                type="button"
                onClick={() => pick(a)}
                className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-wiki-bg-sidebar"
              >
                <span className="text-xs text-wiki-charcoal truncate">{a.title}</span>
                <span className="text-[10px] font-mono text-wiki-text-muted flex-shrink-0">
                  {a.code || 'sem código'}
                </span>
              </button>
            ))}
            {!list.length && (
              <p className="px-3 py-3 text-xs text-wiki-text-muted italic">Nenhum artigo encontrado.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Seletor múltiplo: mostra chips dos códigos escolhidos + picker ──────────
export function ArticleMultiPicker({
  articles = [], values = [], onChange, placeholder = 'Adicionar artigo...',
  excludeIds = [],
}) {
  const selected = values || []
  const exclude = [...excludeIds, ...selected]

  function add(value) {
    if (!value || selected.includes(value)) return
    onChange([...selected, value])
  }

  function remove(value) {
    onChange(selected.filter(v => v !== value))
  }

  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map(v => (
            <span key={v} className="inline-flex items-center gap-1 text-xs border border-wiki-border bg-wiki-bg-sidebar text-wiki-charcoal px-2 py-0.5 rounded">
              {articleRefLabel(articles, v)}
              <button type="button" onClick={() => remove(v)} className="text-wiki-text-muted hover:text-wiki-red">
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex">
        <ArticlePicker
          articles={articles}
          value=""
          onChange={add}
          placeholder={placeholder}
          excludeIds={exclude}
          allowClear={false}
        />
      </div>
    </div>
  )
}
