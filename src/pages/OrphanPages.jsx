import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, GitBranch, Pencil } from 'lucide-react'
import { getPublishedArticles, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { computeOrphans } from '../lib/articleUtils'
import { CategoryIcon } from '../lib/categoryIcons'
import { useAuth } from '../contexts/AuthContext'
import Seo from '../components/Seo'

export default function OrphanPages() {
  const { isAdmin } = useAuth()
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getPublishedArticles().then(list => { setArticles(list); setLoading(false) }).catch(() => setLoading(false))
  }, [])

  const orphans = useMemo(() => computeOrphans(articles), [articles])

  return (
    <div className="animate-fade-in">
      <Seo title="Páginas órfãs" description="Artigos da Vaha Wiki que nenhum outro artigo menciona." path="/special/orphans" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/special" className="wiki-link">Ferramentas especiais</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Páginas órfãs</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <GitBranch size={22} /> Páginas órfãs
        </h1>
        <p className="text-sm text-wiki-text-muted mb-5">
          Artigos publicados que <strong>nenhum outro artigo menciona</strong> com <code className="font-mono text-xs">[[código]]</code>.
          Conecte-os a partir de outros artigos para que os leitores cheguem até eles.
        </p>

        {loading ? (
          <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-6 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : orphans.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted italic text-center">
            Nenhuma página órfã — todos os artigos publicados são mencionados por outro artigo.
          </div>
        ) : (
          <>
            <p className="text-xs text-wiki-text-muted mb-3">
              {orphans.length} {orphans.length === 1 ? 'página órfã' : 'páginas órfãs'}
            </p>
            <ul className="divide-y divide-wiki-border/60 border-y border-wiki-border">
              {orphans.map(a => (
                <li key={a.id} className="flex items-start gap-2 py-2.5 text-sm">
                  <CategoryIcon name={CATEGORY_ICONS[a.category] || 'scroll'} size={14} className="text-wiki-text-muted mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <Link to={`/article/${a.id}`} className="wiki-link font-medium">{a.title}</Link>
                    <div className="text-[11px] text-wiki-text-muted mt-0.5">
                      {CATEGORY_LABELS[a.category] || a.category}
                      {a.code ? <> · <code className="font-mono">[[{a.code}]]</code></> : ' · sem código'}
                    </div>
                    {a.summary && <p className="text-xs text-wiki-text-muted mt-0.5 line-clamp-2">{a.summary}</p>}
                  </div>
                  {isAdmin && (
                    <Link to={`/edit/${a.id}`} className="text-wiki-teal hover:underline text-xs flex items-center gap-1 flex-shrink-0">
                      <Pencil size={11} /> Editar
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
