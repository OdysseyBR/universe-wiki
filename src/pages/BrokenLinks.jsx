import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, FileWarning, Plus, AlertTriangle } from 'lucide-react'
import { getPublishedArticles } from '../lib/db'
import { computeBrokenLinks } from '../lib/articleUtils'
import { useAuth } from '../contexts/AuthContext'
import Seo from '../components/Seo'

export default function BrokenLinks() {
  const { isAdmin } = useAuth()
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getPublishedArticles().then(list => { setArticles(list); setLoading(false) }).catch(() => setLoading(false))
  }, [])

  const broken = useMemo(() => computeBrokenLinks(articles), [articles])

  return (
    <div className="animate-fade-in">
      <Seo title="Links quebrados" description="Menções da Vaha Wiki que apontam para artigos inexistentes." path="/special/broken" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/special" className="wiki-link">Ferramentas especiais</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Links quebrados</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <FileWarning size={22} /> Links quebrados
        </h1>
        <p className="text-sm text-wiki-text-muted mb-5">
          Menções <code className="font-mono text-xs">[[...]]</code> que não encontram nenhum artigo por código ou título único.
          Podem ser um artigo que ainda falta criar ou um código digitado errado.
        </p>

        {loading ? (
          <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-6 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : broken.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted italic text-center">
            Nenhum link quebrado — todas as menções apontam para artigos existentes.
          </div>
        ) : (
          <>
            <p className="text-xs text-wiki-text-muted mb-3">
              {broken.length} {broken.length === 1 ? 'menção quebrada' : 'menções quebradas'} em {articles.length} artigos publicados
            </p>
            <ul className="space-y-3">
              {broken.map(item => (
                <li key={item.target.toLowerCase()} className="border border-wiki-border bg-wiki-bg-infobox p-3 rounded">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-wiki-red font-mono">[[{item.target}]]</span>
                    {item.label !== item.target && (
                      <span className="text-xs text-wiki-text-muted">exibido como “{item.label}”</span>
                    )}
                    {item.ambiguous && (
                      <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide border border-wiki-gold/50 bg-wiki-gold/20 text-wiki-charcoal px-1.5 py-0.5 rounded">
                        <AlertTriangle size={10} /> ambíguo — use o código
                      </span>
                    )}
                    {isAdmin && (
                      <Link
                        to={`/new?title=${encodeURIComponent(item.ambiguous ? '' : item.target)}`}
                        className="ml-auto text-xs text-wiki-teal hover:underline inline-flex items-center gap-1"
                      >
                        <Plus size={11} /> Criar artigo
                      </Link>
                    )}
                  </div>
                  <div className="mt-2 text-xs text-wiki-text-muted flex flex-wrap items-center gap-1.5">
                    <span>Mencionado em:</span>
                    {item.sources.map(src => (
                      <Link key={src.id} to={`/article/${src.id}`}
                        className="border border-wiki-border bg-wiki-surface px-1.5 py-0.5 rounded text-wiki-link hover:border-wiki-teal">
                        {src.title}
                      </Link>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
