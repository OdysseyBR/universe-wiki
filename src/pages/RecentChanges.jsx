import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Clock, Globe, History } from 'lucide-react'
import { getPublishedArticles, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { CategoryIcon } from '../lib/categoryIcons'
import { getUniverseLabel, useUniverses } from '../lib/universes'
import { formatDistanceToNow, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Seo from '../components/Seo'

const PAGE_SIZE = 50

export default function RecentChanges() {
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const universes = useUniverses()

  useEffect(() => {
    getPublishedArticles()
      .then(list => {
        const sorted = [...list].sort((a, b) => {
          const at = a.updatedAt?.toMillis?.() ?? 0
          const bt = b.updatedAt?.toMillis?.() ?? 0
          return bt - at
        })
        setArticles(sorted)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const shown = useMemo(() => articles.slice(0, limit), [articles, limit])

  return (
    <div className="animate-fade-in">
      <Seo title="Mudanças recentes" description="Artigos da Vaha Wiki atualizados recentemente." path="/special/recent" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/special" className="wiki-link">Ferramentas especiais</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Mudanças recentes</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <Clock size={22} /> Mudanças recentes
        </h1>
        <p className="text-sm text-wiki-text-muted mb-5">
          Os artigos publicados atualizados mais recentemente, do mais novo para o mais antigo.
        </p>

        {loading ? (
          <div className="space-y-2">{[...Array(6)].map((_, i) => <div key={i} className="h-6 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : articles.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted italic text-center">
            Nenhum artigo publicado ainda.
          </div>
        ) : (
          <>
            <p className="text-xs text-wiki-text-muted mb-3">
              {articles.length} {articles.length === 1 ? 'página publicada' : 'páginas publicadas'}
            </p>
            <ul className="divide-y divide-wiki-border/60 border-y border-wiki-border">
              {shown.map(a => {
                const date = a.updatedAt?.toDate ? a.updatedAt.toDate() : null
                const uni = getUniverseLabel(a.universe, universes)
                return (
                  <li key={a.id} className="flex items-start gap-2.5 py-3 text-sm">
                    <span className="text-wiki-text-muted mt-0.5 flex-shrink-0">
                      <CategoryIcon name={CATEGORY_ICONS[a.category] || 'scroll'} size={15} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/article/${a.id}`} className="wiki-link font-semibold">{a.title}</Link>
                        {uni && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] bg-wiki-teal/10 border border-wiki-teal/25 text-wiki-teal px-1.5 py-0.5 rounded font-medium">
                            <Globe size={9} /> {uni}
                          </span>
                        )}
                        <span className="text-[10px] text-wiki-text-muted">
                          {CATEGORY_LABELS[a.category] || a.category}
                        </span>
                      </div>
                      {a.summary && <p className="text-xs text-wiki-text-muted mt-0.5 line-clamp-2">{a.summary}</p>}
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <div className="text-xs text-wiki-text-muted flex items-center gap-1 justify-end">
                        <History size={10} />
                        {date ? formatDistanceToNow(date, { locale: ptBR, addSuffix: true }) : '—'}
                      </div>
                      {date && (
                        <div className="text-[10px] text-wiki-text-muted/80">{format(date, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {articles.length > limit && (
              <div className="mt-4 text-center">
                <button onClick={() => setLimit(l => l + PAGE_SIZE)} className="btn-wiki text-xs">
                  Mostrar mais ({articles.length - shown.length} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
