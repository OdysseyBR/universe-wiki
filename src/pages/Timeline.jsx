import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, History, Search, Globe, CalendarDays } from 'lucide-react'
import { getPublishedArticles } from '../lib/db'
import { buildArticleIndex, resolveWikiTarget } from '../lib/wikilink'
import { useUniverses, getUniverseLabel } from '../lib/universes'
import Seo from '../components/Seo'

function eventYear(ev) {
  return Number.isFinite(ev.year) ? ev.year : null
}

export default function Timeline() {
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [universe, setUniverse] = useState('')
  const [era, setEra] = useState('')
  const [expanded, setExpanded] = useState({})
  const universes = useUniverses()

  useEffect(() => {
    getPublishedArticles()
      .then(list => { setArticles(list); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const index = useMemo(() => buildArticleIndex(articles), [articles])

  // Junta os eventos de todos os artigos publicados e ordena cronologicamente.
  const events = useMemo(() => {
    const out = []
    for (const a of articles) {
      if (!Array.isArray(a.timeline)) continue
      for (const ev of a.timeline) {
        if (!ev || (!ev.title && !ev.description)) continue
        out.push({
          ...ev,
          year: eventYear(ev),
          article: a,
        })
      }
    }
    return out.sort((x, y) => {
      const xy = x.year == null ? Infinity : x.year
      const yy = y.year == null ? Infinity : y.year
      if (xy !== yy) return xy - yy
      return String(x.era || '').localeCompare(String(y.era || ''), 'pt-BR')
    })
  }, [articles])

  const eras = useMemo(() => {
    const set = new Set()
    for (const ev of events) if (ev.era) set.add(ev.era)
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [events])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return events.filter(ev => {
      if (universe && ev.article.universe !== universe) return false
      if (era && ev.era !== era) return false
      if (!term) return true
      return (ev.title || '').toLowerCase().includes(term) ||
        (ev.description || '').toLowerCase().includes(term) ||
        (ev.article.title || '').toLowerCase().includes(term) ||
        String(ev.year ?? '').includes(term)
    })
  }, [events, q, universe, era])

  function toggle(key) {
    setExpanded(prev => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <div className="animate-fade-in">
      <Seo title="Linha do tempo" description="Eventos históricos dos universos da Vaha Wiki, em ordem cronológica." path="/timeline" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Linha do tempo</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <History size={22} /> Linha do tempo
        </h1>
        <p className="text-sm text-wiki-text-muted mb-4">
          Todos os eventos cadastrados nos artigos publicados, do mais antigo ao mais recente.
          Cada evento pertence ao artigo em que foi registrado.
        </p>

        <div className="flex flex-wrap gap-2 mb-5">
          <div className="flex items-center gap-1.5 border border-wiki-border bg-wiki-surface px-2 rounded flex-1 min-w-48">
            <Search size={13} className="text-wiki-text-muted flex-shrink-0" />
            <input
              type="text"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Filtrar por evento, ano ou artigo..."
              className="flex-1 py-1.5 text-sm bg-transparent outline-none text-wiki-text placeholder-wiki-silver"
            />
          </div>
          <select value={universe} onChange={e => setUniverse(e.target.value)}
            className="text-sm border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none max-w-56">
            <option value="">Todos os universos</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
          <select value={era} onChange={e => setEra(e.target.value)}
            className="text-sm border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none max-w-56">
            <option value="">Todas as eras</option>
            {eras.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>

        {loading ? (
          <div className="space-y-3">{[...Array(6)].map((_, i) => <div key={i} className="h-16 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : events.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted text-center">
            <p className="italic mb-2">Nenhum evento na linha do tempo ainda.</p>
            <p className="text-xs">
              No editor de qualquer artigo, use a seção <strong>Linha do tempo</strong> para adicionar eventos com ano, era e descrição.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted italic text-center">
            Nenhum evento corresponde aos filtros.
          </div>
        ) : (
          <>
            <p className="text-xs text-wiki-text-muted mb-4">
              {filtered.length} {filtered.length === 1 ? 'evento' : 'eventos'}
              {filtered.length !== events.length ? ` de ${events.length}` : ''}
              {filtered.some(e => e.year == null) ? ' · eventos sem ano aparecem no final' : ''}
            </p>

            <ol className="relative border-l-2 border-wiki-border ml-2 space-y-4">
              {filtered.map((ev, i) => {
                const key = `${ev.article.id}-${i}`
                const isOpen = !!expanded[key]
                const resolved = ev.code ? resolveWikiTarget(ev.code, index).article : null
                const uni = getUniverseLabel(ev.article.universe, universes)
                return (
                  <li key={key} className="ml-5 relative">
                    <span className={`absolute -left-[27px] top-2 w-3 h-3 rounded-full border-2 border-wiki-surface ${ev.year != null ? 'bg-wiki-teal' : 'bg-wiki-border-dark'}`} />
                    <div className="border border-wiki-border bg-wiki-surface rounded hover:border-wiki-teal transition-colors">
                      <button type="button" onClick={() => toggle(key)} className="w-full text-left p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center gap-1 text-xs font-bold px-1.5 py-0.5 rounded ${ev.year != null ? 'bg-wiki-navy/10 text-wiki-navy' : 'bg-wiki-bg-sidebar text-wiki-text-muted'}`}>
                            <CalendarDays size={10} />
                            {ev.year != null ? ev.year : 'sem ano'}
                          </span>
                          {ev.era && (
                            <span className="text-[10px] uppercase tracking-wide border border-wiki-border bg-wiki-bg-sidebar text-wiki-text-muted px-1.5 py-0.5 rounded">
                              {ev.era}
                            </span>
                          )}
                          {ev.title && <span className="text-sm font-semibold text-wiki-charcoal">{ev.title}</span>}
                        </div>
                        {ev.description && !isOpen && (
                          <p className="text-xs text-wiki-text-muted mt-1 line-clamp-2">{ev.description}</p>
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-3 pb-3 border-t border-wiki-border pt-2 space-y-2">
                          {ev.description && <p className="text-sm text-wiki-text">{ev.description}</p>}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-wiki-text-muted">Evento do artigo:</span>
                            <Link to={`/article/${ev.article.id}`} className="wiki-link font-medium">{ev.article.title}</Link>
                            {uni && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] bg-wiki-teal/10 border border-wiki-teal/25 text-wiki-teal px-1.5 py-0.5 rounded font-medium">
                                <Globe size={9} /> {uni}
                              </span>
                            )}
                            {resolved && (
                              <>
                                <span className="text-wiki-text-muted">·</span>
                                <Link to={`/article/${resolved.id}`} className="wiki-link">ver também: {resolved.title} →</Link>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </div>
    </div>
  )
}
